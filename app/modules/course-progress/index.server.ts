import { db } from "~/db";
import { getCourseFigures, type Queryable } from "./lib/course-figures";
import {
  completeLesson,
  getLessonState,
  openLesson,
  recordWatch,
  type WatchEvent,
} from "./lib/lessons";

export type { CourseFigures, LessonStatus } from "./lib/course-figures";
export type {
  LessonState,
  WatchEvent,
  WriteFailure,
  WriteResult,
} from "./lib/lessons";

/**
 * A Student's progress on courses, bound to a database or an open
 * transaction. The app uses `courseProgress`, which reads the app database;
 * tests and callers inside a transaction build their own.
 */
export function createCourseProgress(database: Queryable) {
  return {
    /**
     * One Student's figures on one course. Never checks Enrollment, so a
     * Lapsed Student still gets their figures (docs/adr/0001).
     */
    getCourseFigures(studentId: number, courseId: number) {
      return getCourseFigures(database, studentId, courseId);
    },

    /**
     * One Student's state on one lesson. Never checks Enrollment, like every
     * read.
     */
    getLessonState(studentId: number, lessonId: number) {
      return getLessonState(database, studentId, lessonId);
    },

    /**
     * Marks the lesson in progress, or leaves it completed if it already is.
     * Resolves to the lesson's status. Needs an Enrollment on the lesson's
     * course.
     */
    openLesson(studentId: number, lessonId: number, now: Date) {
      return openLesson(database, studentId, lessonId);
    },

    /**
     * Makes the lesson a Completed Lesson as of `now`. Needs an Enrollment on
     * the lesson's course.
     */
    completeLesson(studentId: number, lessonId: number, now: Date) {
      return completeLesson(database, studentId, lessonId, now);
    },

    /**
     * Records how far the Student watched the lesson's video at `now`.
     * Rejects a negative position. Needs an Enrollment on the lesson's course.
     */
    recordWatch(
      studentId: number,
      lessonId: number,
      event: WatchEvent,
      now: Date
    ) {
      return recordWatch(database, studentId, lessonId, event, now);
    },
  };
}

// Pure so a route importing this only for its loader doesn't pull the
// database into the client bundle (see `~/db`).
export const courseProgress = /* @__PURE__ */ createCourseProgress(db);
