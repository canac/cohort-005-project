import { db } from "~/db";
import {
  getCourseFigures,
  getRecentCourseIds,
  getStudentIdsWithProgress,
} from "./lib/course-figures";
import {
  completeLesson,
  getBestAttempt,
  getLessonState,
  openLesson,
  recordWatch,
  type WatchEvent,
} from "./lib/lessons";
import { submitQuiz, type QuizAnswers } from "./lib/quizzes";
import type { Queryable } from "./lib/types";

export type { CourseFigures, LessonStatus } from "./lib/course-figures";
export type { LessonState, WatchEvent } from "./lib/lessons";
export type { QuestionResult, QuizAnswers, QuizResult } from "./lib/quizzes";
export type {
  LessonWriteFailure,
  QuizWriteFailure,
  WatchWriteFailure,
  WriteFailure,
  WriteResult,
} from "./lib/types";

/**
 * Throws the HTTP response for a write's failure: 403 for `not-enrolled`,
 * 404 for an unknown lesson or quiz, 400 for a negative position.
 */
export { throwWriteFailure } from "./lib/write-failure";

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
     * The courses the Student most recently started a new lesson on,
     * newest first, at most `limit`. Never checks Enrollment.
     */
    getRecentCourseIds(studentId: number, limit: number) {
      return getRecentCourseIds(database, studentId, limit);
    },

    /**
     * Every Student with progress on the course, enrolled or Lapsed
     * (docs/adr/0001).
     */
    getStudentIdsWithProgress(courseId: number) {
      return getStudentIdsWithProgress(database, courseId);
    },

    /**
     * One Student's state on one lesson. Never checks Enrollment, like every
     * read.
     */
    getLessonState(studentId: number, lessonId: number) {
      return getLessonState(database, studentId, lessonId);
    },

    /**
     * The Student's best attempt at the lesson's quiz, or null if none: the
     * highest score, and a pass over a fail at the same score.
     */
    getBestAttempt(studentId: number, lessonId: number) {
      return getBestAttempt(database, studentId, lessonId);
    },

    /**
     * Marks the lesson in progress, or leaves it completed if it already is.
     * Resolves to the lesson's status. Needs an Enrollment on the lesson's
     * course. Takes `now` like every write, though no start time is stored.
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

    /**
     * Grades an attempt at the quiz against its Pass Mark and stores it as of
     * `now`. The stored pass never changes, even if the Pass Mark does. A
     * question with no answer, or an option from another question, is wrong.
     * Needs an Enrollment on the quiz's course.
     */
    submitQuiz(
      studentId: number,
      quizId: number,
      answers: QuizAnswers,
      now: Date
    ) {
      return submitQuiz(database, studentId, quizId, answers, now);
    },
  };
}

// Pure so a route importing this only for its loader doesn't pull the
// database into the client bundle (see `~/db`).
export const courseProgress = /* @__PURE__ */ createCourseProgress(db);
