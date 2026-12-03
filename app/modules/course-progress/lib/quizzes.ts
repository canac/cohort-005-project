import { asc, eq } from "drizzle-orm";
import {
  lessons,
  modules,
  quizAnswers,
  quizAttempts,
  quizOptions,
  quizQuestions,
  quizzes,
} from "~/db/schema";
import { isEnrolled } from "~/lib/enrollments.server";
import type { Queryable } from "./course-figures";
import type { WriteResult } from "./lessons";

/** The option picked for each question, by question id. */
export type QuizAnswers = Record<number, number>;

export type QuestionResult = {
  questionId: number;
  correct: boolean;
  selectedOptionId: number | null;
  correctOptionId: number | null;
};

export type QuizResult = {
  /** Share of questions answered correctly, from 0 to 1. */
  score: number;
  passed: boolean;
  questions: QuestionResult[];
};

function getQuestionsWithOptions(db: Queryable, quizId: number) {
  return db
    .select({ id: quizQuestions.id })
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quizId))
    .orderBy(asc(quizQuestions.position), asc(quizQuestions.id))
    .all()
    .map((question) => ({
      id: question.id,
      options: db
        .select({ id: quizOptions.id, isCorrect: quizOptions.isCorrect })
        .from(quizOptions)
        .where(eq(quizOptions.questionId, question.id))
        .all(),
    }));
}

export function submitQuiz(
  db: Queryable,
  studentId: number,
  quizId: number,
  answers: QuizAnswers,
  now: Date
): WriteResult<QuizResult> {
  const quiz = db
    .select({ passMark: quizzes.passingScore, courseId: modules.courseId })
    .from(quizzes)
    .innerJoin(lessons, eq(quizzes.lessonId, lessons.id))
    .innerJoin(modules, eq(lessons.moduleId, modules.id))
    .where(eq(quizzes.id, quizId))
    .get();
  if (!quiz) return { ok: false, reason: "unknown-quiz" };
  if (!isEnrolled(db, studentId, quiz.courseId))
    return { ok: false, reason: "not-enrolled" };

  const questions = getQuestionsWithOptions(db, quizId).map(
    ({ id, options }): QuestionResult => {
      const selected = options.find((option) => option.id === answers[id]);
      const correctOptionId =
        options.find((option) => option.isCorrect)?.id ?? null;
      return {
        questionId: id,
        correct: selected !== undefined && selected.id === correctOptionId,
        selectedOptionId: selected?.id ?? null,
        correctOptionId,
      };
    }
  );
  const correctCount = questions.filter((question) => question.correct).length;
  const score = questions.length === 0 ? 0 : correctCount / questions.length;
  const passed = score >= quiz.passMark;

  const attempt = db
    .insert(quizAttempts)
    .values({
      userId: studentId,
      quizId,
      score,
      passed,
      attemptedAt: now.toISOString(),
    })
    .returning({ id: quizAttempts.id })
    .get();
  for (const { questionId, selectedOptionId } of questions) {
    if (selectedOptionId === null) continue;
    db.insert(quizAnswers)
      .values({ attemptId: attempt.id, questionId, selectedOptionId })
      .run();
  }

  return { ok: true, value: { score, passed, questions } };
}
