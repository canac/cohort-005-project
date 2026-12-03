import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, seedBaseData, type TestDb } from "~/test/setup";
import * as schema from "~/db/schema";
import { LessonProgressStatus } from "~/db/schema";
import { createCourseProgress } from "../index.server";

let db: TestDb;
let student: typeof schema.users.$inferSelect;
let course: typeof schema.courses.$inferSelect;

beforeEach(() => {
  db = createTestDb();
  const base = seedBaseData(db);
  student = base.user;
  course = base.course;
});

// ─── Fixtures ───
// The module has no writes for these tables yet, so rows go in directly.
// Kept in one place so a schema change touches only this block.

function addModule(courseId: number, position: number) {
  return db
    .insert(schema.modules)
    .values({ courseId, title: `Module ${position}`, position })
    .returning()
    .get();
}

function addLesson(moduleId: number, position: number) {
  return db
    .insert(schema.lessons)
    .values({ moduleId, title: `Lesson ${position}`, position })
    .returning()
    .get();
}

function setStatus(
  userId: number,
  lessonId: number,
  status: LessonProgressStatus
) {
  db.insert(schema.lessonProgress).values({ userId, lessonId, status }).run();
}

function watch(userId: number, lessonId: number, positionSeconds: number) {
  db.insert(schema.videoWatchEvents)
    .values({ userId, lessonId, eventType: "progress", positionSeconds })
    .run();
}

function addStudent(name: string) {
  return db
    .insert(schema.users)
    .values({
      name,
      email: `${name}@example.com`,
      role: schema.UserRole.Student,
    })
    .returning()
    .get();
}

function addCourse(slug: string) {
  return db
    .insert(schema.courses)
    .values({ ...course, id: undefined, slug })
    .returning()
    .get();
}

function enroll(userId: number, courseId: number) {
  return db
    .insert(schema.enrollments)
    .values({ userId, courseId })
    .returning()
    .get();
}

function removeEnrollment(enrollmentId: number) {
  db.delete(schema.enrollments)
    .where(eq(schema.enrollments.id, enrollmentId))
    .run();
}

describe("getCourseFigures", () => {
  it("shows zero Course Progress for a course with no lessons", () => {
    const figures = createCourseProgress(db).getCourseFigures(
      student.id,
      course.id
    );

    expect(figures).toEqual({
      progress: 0,
      completedLessons: 0,
      totalLessons: 0,
      secondsWatched: 0,
      lessonStatuses: {},
      nextLessonId: null,
    });
  });

  it("counts Completed Lessons and lists each opened lesson's status", () => {
    const second = addModule(course.id, 2);
    const first = addModule(course.id, 1);
    const later = addLesson(second.id, 1);
    const intro = addLesson(first.id, 1);
    const basics = addLesson(first.id, 2);
    setStatus(student.id, intro.id, LessonProgressStatus.Completed);
    setStatus(student.id, later.id, LessonProgressStatus.InProgress);

    const figures = createCourseProgress(db).getCourseFigures(
      student.id,
      course.id
    );

    expect(figures).toEqual({
      progress: 33,
      completedLessons: 1,
      totalLessons: 3,
      secondsWatched: 0,
      lessonStatuses: {
        [intro.id]: LessonProgressStatus.Completed,
        [later.id]: LessonProgressStatus.InProgress,
      },
      nextLessonId: basics.id,
    });
  });

  it("shows full Course Progress and no next lesson once every lesson is completed", () => {
    const module = addModule(course.id, 1);
    const intro = addLesson(module.id, 1);
    const basics = addLesson(module.id, 2);
    setStatus(student.id, intro.id, LessonProgressStatus.Completed);
    setStatus(student.id, basics.id, LessonProgressStatus.Completed);

    const figures = createCourseProgress(db).getCourseFigures(
      student.id,
      course.id
    );

    expect(figures).toMatchObject({
      progress: 100,
      completedLessons: 2,
      totalLessons: 2,
      nextLessonId: null,
    });
  });

  it("adds up the furthest point Watched in each of the course's lessons", () => {
    const module = addModule(course.id, 1);
    const intro = addLesson(module.id, 1);
    const basics = addLesson(module.id, 2);
    const elsewhere = addLesson(addModule(addCourse("other").id, 1).id, 1);
    const classmate = addStudent("classmate");
    watch(student.id, intro.id, 120);
    watch(student.id, intro.id, 300);
    watch(student.id, intro.id, 60);
    watch(student.id, basics.id, 90);
    watch(student.id, elsewhere.id, 5000);
    watch(classmate.id, intro.id, 1000);

    const figures = createCourseProgress(db).getCourseFigures(
      student.id,
      course.id
    );

    expect(figures.secondsWatched).toBe(390);
  });

  it("still returns a Lapsed Student's figures after their Enrollment ends", () => {
    const module = addModule(course.id, 1);
    const intro = addLesson(module.id, 1);
    addLesson(module.id, 2);
    const enrollment = enroll(student.id, course.id);
    setStatus(student.id, intro.id, LessonProgressStatus.Completed);
    watch(student.id, intro.id, 240);
    removeEnrollment(enrollment.id);

    const figures = createCourseProgress(db).getCourseFigures(
      student.id,
      course.id
    );

    expect(figures).toMatchObject({
      progress: 50,
      completedLessons: 1,
      totalLessons: 2,
      secondsWatched: 240,
    });
  });
});
