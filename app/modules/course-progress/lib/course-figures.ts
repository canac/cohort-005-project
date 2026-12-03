import { and, asc, desc, eq, inArray, max } from "drizzle-orm";
import {
  lessonProgress,
  lessons,
  LessonProgressStatus,
  modules,
  videoWatchEvents,
} from "~/db/schema";
import type { Queryable } from "./types";

export type LessonStatus =
  LessonProgressStatus.InProgress | LessonProgressStatus.Completed;

export type CourseFigures = {
  /** Course Progress: share of lessons completed, as a whole-number percent. */
  progress: number;
  completedLessons: number;
  totalLessons: number;
  secondsWatched: number;
  /** Status of each lesson the Student has opened, by lesson id. */
  lessonStatuses: Record<number, LessonStatus>;
  /** First lesson in course order that isn't completed, or null if none. */
  nextLessonId: number | null;
};

function getLessonIdsInCourseOrder(db: Queryable, courseId: number) {
  return db
    .select({ id: lessons.id })
    .from(lessons)
    .innerJoin(modules, eq(lessons.moduleId, modules.id))
    .where(eq(modules.courseId, courseId))
    .orderBy(
      asc(modules.position),
      asc(modules.id),
      asc(lessons.position),
      asc(lessons.id)
    )
    .all()
    .map((lesson) => lesson.id);
}

function getLessonStatuses(
  db: Queryable,
  studentId: number,
  lessonIds: number[]
) {
  const statuses: Record<number, LessonStatus> = {};
  if (lessonIds.length === 0) return statuses;

  const rows = db
    .select({
      lessonId: lessonProgress.lessonId,
      status: lessonProgress.status,
    })
    .from(lessonProgress)
    .where(
      and(
        eq(lessonProgress.userId, studentId),
        inArray(lessonProgress.lessonId, lessonIds)
      )
    )
    .all();

  for (const { lessonId, status } of rows) {
    const strongest = strongestStatus([statuses[lessonId], status]);
    if (strongest !== LessonProgressStatus.NotStarted) {
      statuses[lessonId] = strongest;
    }
  }
  return statuses;
}

/** The status a Student's lesson has, given every progress row they have on it. */
export function strongestStatus(
  statuses: (LessonProgressStatus | undefined)[]
): LessonProgressStatus {
  // Duplicate rows can exist (no unique index); a completion always wins.
  if (statuses.includes(LessonProgressStatus.Completed)) {
    return LessonProgressStatus.Completed;
  }
  if (statuses.includes(LessonProgressStatus.InProgress)) {
    return LessonProgressStatus.InProgress;
  }
  return LessonProgressStatus.NotStarted;
}

function getSecondsWatched(
  db: Queryable,
  studentId: number,
  lessonIds: number[]
) {
  if (lessonIds.length === 0) return 0;

  return db
    .select({
      furthest: max(videoWatchEvents.positionSeconds),
      lengthMinutes: lessons.durationMinutes,
    })
    .from(videoWatchEvents)
    .innerJoin(lessons, eq(videoWatchEvents.lessonId, lessons.id))
    .where(
      and(
        eq(videoWatchEvents.userId, studentId),
        inArray(videoWatchEvents.lessonId, lessonIds)
      )
    )
    .groupBy(videoWatchEvents.lessonId)
    .all()
    .reduce(
      (total, { furthest, lengthMinutes }) =>
        total + capAtLength(furthest ?? 0, lengthMinutes),
      0
    );
}

// Capped on read so every raw watch event stays as evidence (docs/adr/0001).
function capAtLength(seconds: number, lengthMinutes: number | null) {
  return lengthMinutes ? Math.min(seconds, lengthMinutes * 60) : seconds;
}

export function getCourseFigures(
  db: Queryable,
  studentId: number,
  courseId: number
): CourseFigures {
  const lessonIds = getLessonIdsInCourseOrder(db, courseId);
  const lessonStatuses = getLessonStatuses(db, studentId, lessonIds);
  const isCompleted = (lessonId: number) =>
    lessonStatuses[lessonId] === LessonProgressStatus.Completed;

  const completedLessons = lessonIds.filter(isCompleted).length;
  const totalLessons = lessonIds.length;

  return {
    progress:
      totalLessons === 0
        ? 0
        : Math.round((completedLessons / totalLessons) * 100),
    completedLessons,
    totalLessons,
    secondsWatched: getSecondsWatched(db, studentId, lessonIds),
    lessonStatuses,
    nextLessonId: lessonIds.find((id) => !isCompleted(id)) ?? null,
  };
}

export function getRecentCourseIds(
  db: Queryable,
  studentId: number,
  limit: number
) {
  const latestProgress = max(lessonProgress.id);
  return db
    .select({ courseId: modules.courseId })
    .from(lessonProgress)
    .innerJoin(lessons, eq(lessonProgress.lessonId, lessons.id))
    .innerJoin(modules, eq(lessons.moduleId, modules.id))
    .where(eq(lessonProgress.userId, studentId))
    .groupBy(modules.courseId)
    .orderBy(desc(latestProgress))
    .limit(limit)
    .all()
    .map((row) => row.courseId);
}

export function getStudentIdsWithProgress(db: Queryable, courseId: number) {
  return db
    .selectDistinct({ studentId: lessonProgress.userId })
    .from(lessonProgress)
    .innerJoin(lessons, eq(lessonProgress.lessonId, lessons.id))
    .innerJoin(modules, eq(lessons.moduleId, modules.id))
    .where(eq(modules.courseId, courseId))
    .all()
    .map((row) => row.studentId);
}
