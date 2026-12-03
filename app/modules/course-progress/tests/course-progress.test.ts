import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, seedBaseData, type TestDb } from "~/test/setup";
import * as schema from "~/db/schema";
import { LessonProgressStatus } from "~/db/schema";
import { createCourseProgress } from "../index.server";

const NOW = new Date("2026-10-06T12:00:00.000Z");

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
// The module doesn't own these tables, so rows go in directly.
// Kept in one place so a schema change touches only this block.

function addModule(courseId: number, position: number) {
  return db
    .insert(schema.modules)
    .values({ courseId, title: `Module ${position}`, position })
    .returning()
    .get();
}

function addLesson(
  moduleId: number,
  position: number,
  durationMinutes: number | null = null
) {
  return db
    .insert(schema.lessons)
    .values({
      moduleId,
      title: `Lesson ${position}`,
      position,
      durationMinutes,
    })
    .returning()
    .get();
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

function open(userId: number, lessonId: number) {
  createCourseProgress(db).openLesson(userId, lessonId, NOW);
}

function complete(userId: number, lessonId: number) {
  createCourseProgress(db).completeLesson(userId, lessonId, NOW);
}

function watch(userId: number, lessonId: number, positionSeconds: number) {
  createCourseProgress(db).recordWatch(
    userId,
    lessonId,
    { eventType: "progress", positionSeconds },
    NOW
  );
}

type QuizSpec = { passMark: number; questions: number };

/** Each question gets a right and a wrong option. */
function addQuiz(lessonId: number, { passMark, questions }: QuizSpec) {
  const quiz = db
    .insert(schema.quizzes)
    .values({ lessonId, title: "Quiz", passingScore: passMark })
    .returning()
    .get();
  const answers = Array.from({ length: questions }, (_, index) => {
    const question = db
      .insert(schema.quizQuestions)
      .values({
        quizId: quiz.id,
        questionText: `Question ${index + 1}`,
        questionType: schema.QuestionType.MultipleChoice,
        position: index + 1,
      })
      .returning()
      .get();
    const [right, wrong] = [true, false].map(
      (isCorrect) =>
        db
          .insert(schema.quizOptions)
          .values({
            questionId: question.id,
            optionText: isCorrect ? "Right" : "Wrong",
            isCorrect,
          })
          .returning()
          .get().id
    );
    return { questionId: question.id, right, wrong };
  });
  return { quiz, answers };
}

function setPassMark(quizId: number, passMark: number) {
  db.update(schema.quizzes)
    .set({ passingScore: passMark })
    .where(eq(schema.quizzes.id, quizId))
    .run();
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
    enroll(student.id, course.id);
    complete(student.id, intro.id);
    open(student.id, later.id);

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
    enroll(student.id, course.id);
    complete(student.id, intro.id);
    complete(student.id, basics.id);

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
    const other = addCourse("other");
    const elsewhere = addLesson(addModule(other.id, 1).id, 1);
    const classmate = addStudent("classmate");
    enroll(student.id, course.id);
    enroll(student.id, other.id);
    enroll(classmate.id, course.id);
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

  it("counts each lesson's Watched only up to its length", () => {
    const module = addModule(course.id, 1);
    const fiveMinutes = addLesson(module.id, 1, 5);
    const tenMinutes = addLesson(module.id, 2, 10);
    enroll(student.id, course.id);
    watch(student.id, fiveMinutes.id, 99999);
    watch(student.id, tenMinutes.id, 200);

    const figures = createCourseProgress(db).getCourseFigures(
      student.id,
      course.id
    );

    expect(figures.secondsWatched).toBe(300 + 200);
  });

  it("leaves Watched uncapped for a lesson with no length", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1, null);
    enroll(student.id, course.id);
    watch(student.id, lesson.id, 99999);

    const figures = createCourseProgress(db).getCourseFigures(
      student.id,
      course.id
    );

    expect(figures.secondsWatched).toBe(99999);
  });

  it("still returns a Lapsed Student's figures after their Enrollment ends", () => {
    const module = addModule(course.id, 1);
    const intro = addLesson(module.id, 1);
    addLesson(module.id, 2);
    const enrollment = enroll(student.id, course.id);
    complete(student.id, intro.id);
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

describe("openLesson", () => {
  it("marks the lesson in progress", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    enroll(student.id, course.id);
    const progress = createCourseProgress(db);

    const result = progress.openLesson(student.id, lesson.id, NOW);

    expect(result).toEqual({
      ok: true,
      value: LessonProgressStatus.InProgress,
    });
    expect(progress.getLessonState(student.id, lesson.id).status).toBe(
      LessonProgressStatus.InProgress
    );
  });
  it("keeps a completed lesson completed", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    enroll(student.id, course.id);
    const progress = createCourseProgress(db);
    progress.completeLesson(student.id, lesson.id, NOW);

    const result = progress.openLesson(student.id, lesson.id, NOW);

    expect(result).toEqual({ ok: true, value: LessonProgressStatus.Completed });
    expect(progress.getCourseFigures(student.id, course.id).progress).toBe(100);
  });
});

describe("completeLesson", () => {
  it("makes the lesson a Completed Lesson in Course Progress", () => {
    const module = addModule(course.id, 1);
    const intro = addLesson(module.id, 1);
    addLesson(module.id, 2);
    enroll(student.id, course.id);
    const progress = createCourseProgress(db);
    progress.openLesson(student.id, intro.id, NOW);

    const result = progress.completeLesson(student.id, intro.id, NOW);

    expect(result).toEqual({ ok: true, value: LessonProgressStatus.Completed });
    expect(progress.getCourseFigures(student.id, course.id)).toMatchObject({
      progress: 50,
      completedLessons: 1,
      lessonStatuses: { [intro.id]: LessonProgressStatus.Completed },
    });
  });

  it("completes a lesson the Student never opened", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    enroll(student.id, course.id);
    const progress = createCourseProgress(db);

    progress.completeLesson(student.id, lesson.id, NOW);

    expect(progress.getLessonState(student.id, lesson.id).status).toBe(
      LessonProgressStatus.Completed
    );
  });
});

describe("recordWatch", () => {
  it("resumes at the latest position and shares the furthest point of the lesson's length", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1, 10);
    enroll(student.id, course.id);
    const progress = createCourseProgress(db);
    const minuteLater = new Date(NOW.getTime() + 60_000);

    const result = progress.recordWatch(
      student.id,
      lesson.id,
      { eventType: "pause", positionSeconds: 300 },
      NOW
    );
    progress.recordWatch(
      student.id,
      lesson.id,
      { eventType: "play", positionSeconds: 120 },
      minuteLater
    );

    expect(result).toEqual({ ok: true, value: undefined });
    expect(progress.getLessonState(student.id, lesson.id)).toEqual({
      status: LessonProgressStatus.NotStarted,
      resumeSeconds: 120,
      shareWatched: 0.5,
      bestAttempt: null,
    });
  });
});

describe("getLessonState", () => {
  it("shows nothing watched of a lesson with no length", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1, null);
    enroll(student.id, course.id);
    watch(student.id, lesson.id, 200);

    expect(
      createCourseProgress(db).getLessonState(student.id, lesson.id)
    ).toEqual({
      status: LessonProgressStatus.NotStarted,
      resumeSeconds: 200,
      shareWatched: 0,
      bestAttempt: null,
    });
  });

  it("shows the Student's highest-scoring quiz attempt", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    const { quiz, answers } = addQuiz(lesson.id, {
      passMark: 0.5,
      questions: 2,
    });
    const classmate = addStudent("classmate");
    enroll(student.id, course.id);
    enroll(classmate.id, course.id);
    const progress = createCourseProgress(db);
    const [first, second] = answers;
    const allRight = {
      [first.questionId]: first.right,
      [second.questionId]: second.right,
    };
    progress.submitQuiz(
      student.id,
      quiz.id,
      { [first.questionId]: first.wrong },
      NOW
    );
    progress.submitQuiz(
      student.id,
      quiz.id,
      { [first.questionId]: first.right },
      NOW
    );
    progress.submitQuiz(student.id, quiz.id, {}, NOW);
    progress.submitQuiz(classmate.id, quiz.id, allRight, NOW);

    expect(progress.getLessonState(student.id, lesson.id).bestAttempt).toEqual({
      score: 0.5,
      passed: true,
    });
  });

  it("never shares more than the whole lesson", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1, 1);
    enroll(student.id, course.id);
    watch(student.id, lesson.id, 90);

    expect(
      createCourseProgress(db).getLessonState(student.id, lesson.id)
        .shareWatched
    ).toBe(1);
  });
});

describe("recordWatch refusals", () => {
  it("refuses a negative position and records nothing", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1, 10);
    enroll(student.id, course.id);
    const progress = createCourseProgress(db);

    const result = progress.recordWatch(
      student.id,
      lesson.id,
      { eventType: "progress", positionSeconds: -5 },
      NOW
    );

    expect(result).toEqual({ ok: false, reason: "negative-position" });
    expect(progress.getLessonState(student.id, lesson.id).resumeSeconds).toBe(
      0
    );
  });

  it("records nothing for a Student with no Enrollment", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    const progress = createCourseProgress(db);

    progress.recordWatch(
      student.id,
      lesson.id,
      { eventType: "progress", positionSeconds: 30 },
      NOW
    );

    expect(
      progress.getCourseFigures(student.id, course.id).secondsWatched
    ).toBe(0);
  });
});

describe("submitQuiz", () => {
  it("passes a score exactly at the quiz's Pass Mark", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    const { quiz, answers } = addQuiz(lesson.id, {
      passMark: 0.5,
      questions: 2,
    });
    enroll(student.id, course.id);

    const result = createCourseProgress(db).submitQuiz(
      student.id,
      quiz.id,
      {
        [answers[0].questionId]: answers[0].right,
        [answers[1].questionId]: answers[1].wrong,
      },
      NOW
    );

    expect(result).toEqual({
      ok: true,
      value: {
        score: 0.5,
        passed: true,
        questions: [
          {
            questionId: answers[0].questionId,
            correct: true,
            selectedOptionId: answers[0].right,
            correctOptionId: answers[0].right,
          },
          {
            questionId: answers[1].questionId,
            correct: false,
            selectedOptionId: answers[1].wrong,
            correctOptionId: answers[1].right,
          },
        ],
      },
    });
  });
});

describe("submitQuiz pass and fail", () => {
  it("fails a score just below the Pass Mark", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    const { quiz, answers } = addQuiz(lesson.id, {
      passMark: 0.67,
      questions: 3,
    });
    enroll(student.id, course.id);

    const result = createCourseProgress(db).submitQuiz(
      student.id,
      quiz.id,
      {
        [answers[0].questionId]: answers[0].right,
        [answers[1].questionId]: answers[1].right,
        [answers[2].questionId]: answers[2].wrong,
      },
      NOW
    );

    expect(result).toMatchObject({ ok: true, value: { passed: false } });
  });

  it("keeps a stored pass after the Pass Mark is raised", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    const { quiz, answers } = addQuiz(lesson.id, {
      passMark: 0.5,
      questions: 2,
    });
    enroll(student.id, course.id);
    const progress = createCourseProgress(db);
    progress.submitQuiz(
      student.id,
      quiz.id,
      { [answers[0].questionId]: answers[0].right },
      NOW
    );

    setPassMark(quiz.id, 0.9);

    expect(progress.getLessonState(student.id, lesson.id).bestAttempt).toEqual({
      score: 0.5,
      passed: true,
    });
  });
});

describe("submitQuiz refusals", () => {
  it("refuses a Student with no Enrollment and stores no attempt", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    const { quiz, answers } = addQuiz(lesson.id, {
      passMark: 0.5,
      questions: 1,
    });
    const progress = createCourseProgress(db);

    const result = progress.submitQuiz(
      student.id,
      quiz.id,
      { [answers[0].questionId]: answers[0].right },
      NOW
    );

    expect(result).toEqual({ ok: false, reason: "not-enrolled" });
    expect(
      progress.getLessonState(student.id, lesson.id).bestAttempt
    ).toBeNull();
  });

  it("refuses a quiz on a course the Student isn't enrolled on", () => {
    const other = addCourse("other");
    const lesson = addLesson(addModule(other.id, 1).id, 1);
    const { quiz } = addQuiz(lesson.id, { passMark: 0.5, questions: 1 });
    enroll(student.id, course.id);

    expect(
      createCourseProgress(db).submitQuiz(student.id, quiz.id, {}, NOW)
    ).toEqual({ ok: false, reason: "not-enrolled" });
  });

  it("refuses a quiz that doesn't exist", () => {
    enroll(student.id, course.id);

    expect(
      createCourseProgress(db).submitQuiz(student.id, 9999, {}, NOW)
    ).toEqual({ ok: false, reason: "unknown-quiz" });
  });
});

describe("every write", () => {
  const writes = {
    openLesson: (studentId: number, lessonId: number) =>
      createCourseProgress(db).openLesson(studentId, lessonId, NOW),
    completeLesson: (studentId: number, lessonId: number) =>
      createCourseProgress(db).completeLesson(studentId, lessonId, NOW),
    recordWatch: (studentId: number, lessonId: number) =>
      createCourseProgress(db).recordWatch(
        studentId,
        lessonId,
        { eventType: "progress", positionSeconds: 30 },
        NOW
      ),
  };

  describe.each(Object.entries(writes))("%s", (_name, write) => {
    it("refuses a Student with no Enrollment", () => {
      const lesson = addLesson(addModule(course.id, 1).id, 1);

      expect(write(student.id, lesson.id)).toEqual({
        ok: false,
        reason: "not-enrolled",
      });
    });

    it("refuses a lesson on a course the Student isn't enrolled on", () => {
      const other = addCourse("other");
      const lesson = addLesson(addModule(other.id, 1).id, 1);
      enroll(student.id, course.id);

      expect(write(student.id, lesson.id)).toEqual({
        ok: false,
        reason: "not-enrolled",
      });
    });

    it("refuses a lesson that doesn't exist", () => {
      enroll(student.id, course.id);

      expect(write(student.id, 9999)).toEqual({
        ok: false,
        reason: "unknown-lesson",
      });
    });
  });
});

describe("getBestAttempt", () => {
  it("prefers a pass over a fail at the same score", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    const { quiz, answers } = addQuiz(lesson.id, {
      passMark: 0.9,
      questions: 2,
    });
    enroll(student.id, course.id);
    const progress = createCourseProgress(db);
    const halfRight = { [answers[0].questionId]: answers[0].right };
    progress.submitQuiz(student.id, quiz.id, halfRight, NOW);
    setPassMark(quiz.id, 0.5);
    progress.submitQuiz(student.id, quiz.id, halfRight, NOW);

    expect(progress.getBestAttempt(student.id, lesson.id)).toEqual({
      score: 0.5,
      passed: true,
    });
  });

  it("is null before any attempt", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    addQuiz(lesson.id, { passMark: 0.5, questions: 1 });

    expect(
      createCourseProgress(db).getBestAttempt(student.id, lesson.id)
    ).toBeNull();
  });
});

describe("getRecentCourseIds", () => {
  it("lists the courses the Student last made progress on, newest first", () => {
    const courses = [course, addCourse("second"), addCourse("third")];
    const [first, second, third] = courses.map((each) => {
      enroll(student.id, each.id);
      return addLesson(addModule(each.id, 1).id, 1);
    });
    open(student.id, first.id);
    open(student.id, second.id);
    open(student.id, third.id);
    complete(student.id, addLesson(first.moduleId, 2).id);

    expect(createCourseProgress(db).getRecentCourseIds(student.id, 2)).toEqual([
      courses[0].id,
      courses[2].id,
    ]);
  });

  it("leaves out other Students' courses", () => {
    const classmate = addStudent("classmate");
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    enroll(classmate.id, course.id);
    open(classmate.id, lesson.id);

    expect(createCourseProgress(db).getRecentCourseIds(student.id, 3)).toEqual(
      []
    );
  });
});

describe("getStudentIdsWithProgress", () => {
  it("lists every Student with progress on the course, Lapsed ones included", () => {
    const lesson = addLesson(addModule(course.id, 1).id, 1);
    const lapsed = addStudent("lapsed");
    const idle = addStudent("idle");
    enroll(student.id, course.id);
    enroll(idle.id, course.id);
    const lapsedEnrollment = enroll(lapsed.id, course.id);
    open(student.id, lesson.id);
    complete(lapsed.id, lesson.id);
    removeEnrollment(lapsedEnrollment.id);

    expect(
      createCourseProgress(db).getStudentIdsWithProgress(course.id).sort()
    ).toEqual([student.id, lapsed.id].sort());
  });

  it("leaves out progress on other courses", () => {
    const other = addCourse("other");
    const lesson = addLesson(addModule(other.id, 1).id, 1);
    enroll(student.id, other.id);
    open(student.id, lesson.id);

    expect(
      createCourseProgress(db).getStudentIdsWithProgress(course.id)
    ).toEqual([]);
  });
});
