import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb, seedBaseData } from "~/test/setup";
import * as schema from "~/db/schema";
import {
  getBookmark,
  getNote,
  getSavedBookmarks,
  getSavedNotes,
  saveNote,
  toggleBookmark,
} from "./saved.server";

type TestDb = ReturnType<typeof createTestDb>;

const NOW = new Date(2026, 9, 6, 12, 0, 0);
const LATER = new Date(2026, 9, 7, 12, 0, 0);

let db: TestDb;
let base: ReturnType<typeof seedBaseData>;
let lessonId: number;
let otherLessonId: number;

beforeEach(() => {
  db = createTestDb();
  base = seedBaseData(db);

  const module = db
    .insert(schema.modules)
    .values({ courseId: base.course.id, title: "Basics", position: 1 })
    .returning()
    .get();

  lessonId = db
    .insert(schema.lessons)
    .values({ moduleId: module.id, title: "Lesson 1", position: 1 })
    .returning()
    .get().id;

  otherLessonId = db
    .insert(schema.lessons)
    .values({ moduleId: module.id, title: "Lesson 2", position: 2 })
    .returning()
    .get().id;
});

describe("toggling a Bookmark", () => {
  it("adds a Bookmark the first time and removes it the second", () => {
    expect(toggleBookmark(db, base.user.id, lessonId)).toBe(true);
    expect(getBookmark(db, base.user.id, lessonId)).toBeDefined();

    expect(toggleBookmark(db, base.user.id, lessonId)).toBe(false);
    expect(getBookmark(db, base.user.id, lessonId)).toBeUndefined();
  });

  it("keeps each Student's Bookmarks separate", () => {
    toggleBookmark(db, base.user.id, lessonId);

    expect(getBookmark(db, base.instructor.id, lessonId)).toBeUndefined();
  });
});

describe("saving a Note", () => {
  it("creates the Note, then updates the same row", () => {
    saveNote(db, base.user.id, lessonId, "First", NOW);
    saveNote(db, base.user.id, lessonId, "Second", LATER);

    const rows = db.select().from(schema.notes).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      body: "Second",
      createdAt: NOW.toISOString(),
      updatedAt: LATER.toISOString(),
    });
  });

  it("deletes the Note when the body is empty", () => {
    saveNote(db, base.user.id, lessonId, "Something", NOW);
    saveNote(db, base.user.id, lessonId, "", LATER);

    expect(getNote(db, base.user.id, lessonId)).toBeUndefined();
  });

  it("does nothing when there is no Note to clear", () => {
    saveNote(db, base.user.id, lessonId, "", NOW);

    expect(db.select().from(schema.notes).all()).toHaveLength(0);
  });
});

describe("listing what a Student saved", () => {
  it("returns Bookmarks newest first with their Lesson, Module and Course", () => {
    db.insert(schema.bookmarks)
      .values([
        { userId: base.user.id, lessonId, createdAt: NOW.toISOString() },
        {
          userId: base.user.id,
          lessonId: otherLessonId,
          createdAt: LATER.toISOString(),
        },
        { userId: base.instructor.id, lessonId, createdAt: NOW.toISOString() },
      ])
      .run();

    expect(getSavedBookmarks(db, base.user.id)).toEqual([
      expect.objectContaining({
        lessonId: otherLessonId,
        lessonTitle: "Lesson 2",
        moduleTitle: "Basics",
        courseTitle: base.course.title,
        courseSlug: base.course.slug,
      }),
      expect.objectContaining({ lessonId, lessonTitle: "Lesson 1" }),
    ]);
  });

  it("returns Notes most recently edited first", () => {
    saveNote(db, base.user.id, lessonId, "Old", NOW);
    saveNote(db, base.user.id, otherLessonId, "New", LATER);
    saveNote(db, base.instructor.id, lessonId, "Not mine", LATER);

    expect(getSavedNotes(db, base.user.id).map((note) => note.body)).toEqual([
      "New",
      "Old",
    ]);
  });
});
