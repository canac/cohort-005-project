import { db } from "~/db";
import { getCourseFigures, type Queryable } from "./lib/course-figures";

export type { CourseFigures, LessonStatus } from "./lib/course-figures";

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
  };
}

// Pure so a route importing this only for its loader doesn't pull the
// database into the client bundle (see `~/db`).
export const courseProgress = /* @__PURE__ */ createCourseProgress(db);
