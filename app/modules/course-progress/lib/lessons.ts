import { and, desc, eq, max } from "drizzle-orm";
import {
  lessonProgress,
  lessons,
  LessonProgressStatus,
  modules,
  quizAttempts,
  quizzes,
  videoWatchEvents,
} from "~/db/schema";
import { isEnrolled } from "~/lib/enrollments.server";
import { strongestStatus } from "./course-figures";
import type {
  LessonWriteFailure,
  Queryable,
  WatchWriteFailure,
  WriteResult,
} from "./types";

export type LessonState = {
  status: LessonProgressStatus;
  /** Position of the latest watch event, in seconds. */
  resumeSeconds: number;
  /**
   * Furthest point watched as a share of the lesson's length, from 0 to 1.
   * 0 for a lesson with no length.
   */
  shareWatched: number;
  /** Highest-scoring attempt at the lesson's quiz, or null if none. */
  bestAttempt: { score: number; passed: boolean } | null;
};

export type WatchEvent = { eventType: string; positionSeconds: number };

function findCourseOfLesson(db: Queryable, lessonId: number) {
  return db
    .select({ courseId: modules.courseId })
    .from(lessons)
    .innerJoin(modules, eq(lessons.moduleId, modules.id))
    .where(eq(lessons.id, lessonId))
    .get()?.courseId;
}

function checkCanWrite(
  db: Queryable,
  studentId: number,
  lessonId: number
): LessonWriteFailure | null {
  const courseId = findCourseOfLesson(db, lessonId);
  if (courseId === undefined) return "unknown-lesson";
  if (!isEnrolled(db, studentId, courseId)) return "not-enrolled";
  return null;
}

function progressRows(studentId: number, lessonId: number) {
  return and(
    eq(lessonProgress.userId, studentId),
    eq(lessonProgress.lessonId, lessonId)
  );
}

function getStatus(
  db: Queryable,
  studentId: number,
  lessonId: number
): LessonProgressStatus {
  return strongestStatus(
    db
      .select({ status: lessonProgress.status })
      .from(lessonProgress)
      .where(progressRows(studentId, lessonId))
      .all()
      .map((row) => row.status)
  );
}

function setProgress(
  db: Queryable,
  studentId: number,
  lessonId: number,
  values: { status: LessonProgressStatus; completedAt?: string }
) {
  const updated = db
    .update(lessonProgress)
    .set(values)
    .where(progressRows(studentId, lessonId))
    .returning({ id: lessonProgress.id })
    .all();
  if (updated.length === 0) {
    db.insert(lessonProgress)
      .values({ userId: studentId, lessonId, ...values })
      .run();
  }
}

export function openLesson(
  db: Queryable,
  studentId: number,
  lessonId: number
): WriteResult<LessonProgressStatus, LessonWriteFailure> {
  const failure = checkCanWrite(db, studentId, lessonId);
  if (failure) return { ok: false, reason: failure };

  const status = getStatus(db, studentId, lessonId);
  if (status !== LessonProgressStatus.NotStarted)
    return { ok: true, value: status };

  setProgress(db, studentId, lessonId, {
    status: LessonProgressStatus.InProgress,
  });
  return { ok: true, value: LessonProgressStatus.InProgress };
}

export function getBestAttempt(
  db: Queryable,
  studentId: number,
  lessonId: number
) {
  return (
    db
      .select({ score: quizAttempts.score, passed: quizAttempts.passed })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
      .where(
        and(eq(quizAttempts.userId, studentId), eq(quizzes.lessonId, lessonId))
      )
      // An equal score can be stored as both pass and fail if the Pass Mark changed.
      .orderBy(desc(quizAttempts.score), desc(quizAttempts.passed))
      .get() ?? null
  );
}

export function getLessonState(
  db: Queryable,
  studentId: number,
  lessonId: number
): LessonState {
  const watched = and(
    eq(videoWatchEvents.userId, studentId),
    eq(videoWatchEvents.lessonId, lessonId)
  );
  const latest = db
    .select({ positionSeconds: videoWatchEvents.positionSeconds })
    .from(videoWatchEvents)
    .where(watched)
    .orderBy(desc(videoWatchEvents.createdAt), desc(videoWatchEvents.id))
    .get();
  const furthest =
    db
      .select({ seconds: max(videoWatchEvents.positionSeconds) })
      .from(videoWatchEvents)
      .where(watched)
      .get()?.seconds ?? 0;
  const lengthSeconds =
    (db
      .select({ minutes: lessons.durationMinutes })
      .from(lessons)
      .where(eq(lessons.id, lessonId))
      .get()?.minutes ?? 0) * 60;

  return {
    status: getStatus(db, studentId, lessonId),
    resumeSeconds: latest?.positionSeconds ?? 0,
    shareWatched: lengthSeconds > 0 ? Math.min(furthest / lengthSeconds, 1) : 0,
    bestAttempt: getBestAttempt(db, studentId, lessonId),
  };
}

export function completeLesson(
  db: Queryable,
  studentId: number,
  lessonId: number,
  now: Date
): WriteResult<LessonProgressStatus, LessonWriteFailure> {
  const failure = checkCanWrite(db, studentId, lessonId);
  if (failure) return { ok: false, reason: failure };

  setProgress(db, studentId, lessonId, {
    status: LessonProgressStatus.Completed,
    completedAt: now.toISOString(),
  });
  return { ok: true, value: LessonProgressStatus.Completed };
}

/** Keeps every event, even past the lesson's length, as evidence (docs/adr/0001). */
export function recordWatch(
  db: Queryable,
  studentId: number,
  lessonId: number,
  event: WatchEvent,
  now: Date
): WriteResult<void, WatchWriteFailure> {
  const failure = checkCanWrite(db, studentId, lessonId);
  if (failure) return { ok: false, reason: failure };
  if (event.positionSeconds < 0)
    return { ok: false, reason: "negative-position" };

  db.insert(videoWatchEvents)
    .values({
      userId: studentId,
      lessonId,
      eventType: event.eventType,
      positionSeconds: event.positionSeconds,
      createdAt: now.toISOString(),
    })
    .run();
  return { ok: true, value: undefined };
}
