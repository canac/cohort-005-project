import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb, seedBaseData, type TestDb } from "~/test/setup";
import * as schema from "~/db/schema";
import { CourseStatus } from "~/db/schema";
import { markdown } from "~/lib/text";
import { CATALOG_PAGE_SIZE, createCourseCatalog } from "../index.server";

let db: TestDb;
let instructorId: number;
let programmingId: number;
let catalog: ReturnType<typeof createCourseCatalog>;

beforeEach(() => {
  db = createTestDb();
  const base = seedBaseData(db);
  instructorId = base.instructor.id;
  programmingId = base.category.id;
  db.delete(schema.courses).run();
  catalog = createCourseCatalog(db);
});

// ─── Fixtures ───
// No module writes courses yet, so rows go in directly, kept in one place.

let slugCounter = 0;

type CourseFixture = {
  title: string;
  description?: string;
  status?: CourseStatus;
  categoryId?: number;
  createdAt?: string;
};

function addCourse(fixture: CourseFixture) {
  slugCounter += 1;
  return db
    .insert(schema.courses)
    .values({
      title: fixture.title,
      slug: `course-${slugCounter}`,
      description: fixture.description ?? "",
      salesCopy: markdown(fixture.title),
      instructorId,
      categoryId: fixture.categoryId ?? programmingId,
      status: fixture.status ?? CourseStatus.Published,
      ...(fixture.createdAt ? { createdAt: fixture.createdAt } : {}),
    })
    .returning()
    .get();
}

function addCategory(name: string, slug: string) {
  return db.insert(schema.categories).values({ name, slug }).returning().get();
}

function titles(query: Record<string, string>) {
  return catalog
    .search(new URLSearchParams(query))
    .courses.map((course) => course.title);
}

describe("search words", () => {
  beforeEach(() => {
    addCourse({
      title: "Introduction to TypeScript",
      description: "Learn types from scratch",
      createdAt: "2026-01-03T00:00:00.000Z",
    });
    addCourse({
      title: "Design Systems with Tailwind",
      description: "Build a component library",
      createdAt: "2026-01-02T00:00:00.000Z",
    });
    addCourse({
      title: "REST APIs",
      description: "Node and Express",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("matches a word in the title", () => {
    expect(titles({ q: "tailwind" })).toEqual(["Design Systems with Tailwind"]);
  });

  it("matches a word in the description", () => {
    expect(titles({ q: "express" })).toEqual(["REST APIs"]);
  });

  it("ignores case", () => {
    expect(titles({ q: "TYPESCRIPT" })).toEqual(["Introduction to TypeScript"]);
  });

  it("matches each word anywhere, in any order", () => {
    expect(titles({ q: "script type" })).toEqual([
      "Introduction to TypeScript",
    ]);
  });

  it("lets one word match the title and another the description", () => {
    expect(titles({ q: "design library" })).toEqual([
      "Design Systems with Tailwind",
    ]);
  });

  it("needs every word to match", () => {
    expect(titles({ q: "typescript tailwind" })).toEqual([]);
  });

  it("matches a split phrase", () => {
    expect(titles({ q: "  type   script " })).toEqual([
      "Introduction to TypeScript",
    ]);
  });

  it("returns every published course, newest first, for a blank search", () => {
    const all = [
      "Introduction to TypeScript",
      "Design Systems with Tailwind",
      "REST APIs",
    ];
    expect(titles({})).toEqual(all);
    expect(titles({ q: "   " })).toEqual(all);
  });

  it("treats % and _ as plain characters", () => {
    addCourse({ title: "100% CSS", description: "snake_case" });
    expect(titles({ q: "%" })).toEqual(["100% CSS"]);
    expect(titles({ q: "_" })).toEqual(["100% CSS"]);
  });

  it("treats a backslash as a plain character", () => {
    addCourse({ title: "Escaping \\n in strings" });
    addCourse({ title: "Newlines" });
    expect(titles({ q: "\\n" })).toEqual(["Escaping \\n in strings"]);
  });
});

describe("filters", () => {
  it("leaves out unpublished courses", () => {
    addCourse({ title: "Draft Course", status: CourseStatus.Draft });
    addCourse({ title: "Old Course", status: CourseStatus.Archived });
    addCourse({ title: "Live Course" });
    expect(titles({ q: "course" })).toEqual(["Live Course"]);
  });

  it("keeps only the chosen category, together with the search", () => {
    const design = addCategory("Design", "design");
    addCourse({ title: "Design Tokens", categoryId: design.id });
    addCourse({ title: "Design Patterns in Code" });
    expect(titles({ category: "design" })).toEqual(["Design Tokens"]);
    expect(titles({ q: "patterns", category: "design" })).toEqual([]);
    expect(titles({ q: "design", category: "" }).sort()).toEqual([
      "Design Patterns in Code",
      "Design Tokens",
    ]);
  });

  it("returns the parsed filters, with blanks as unset", () => {
    const { filters } = catalog.search(
      new URLSearchParams({ q: "  react ", category: "" })
    );
    expect(filters).toEqual({ search: "react", category: null });
  });

  it("puts the later-added course first when two share a date", () => {
    const createdAt = "2026-02-01T00:00:00.000Z";
    addCourse({ title: "First Added", createdAt });
    addCourse({ title: "Second Added", createdAt });
    expect(titles({})).toEqual(["Second Added", "First Added"]);
  });

  it("returns at most one page of courses", () => {
    for (let i = 0; i <= CATALOG_PAGE_SIZE; i += 1) {
      addCourse({ title: `Course ${i}` });
    }
    expect(titles({})).toHaveLength(CATALOG_PAGE_SIZE);
  });

  it("returns the instructor and category with each course", () => {
    addCourse({ title: "Only Course" });
    const [course] = catalog.search(new URLSearchParams()).courses;
    expect(course).toMatchObject({
      instructorId,
      instructorName: "Test Instructor",
      categoryName: "Programming",
    });
  });
});

describe("categories", () => {
  it("lists every category by name, with its slug", () => {
    addCategory("Design", "design");
    addCategory("Business", "business");
    expect(catalog.categories()).toEqual([
      { id: expect.any(Number), name: "Business", slug: "business" },
      { id: expect.any(Number), name: "Design", slug: "design" },
      { id: programmingId, name: "Programming", slug: "programming" },
    ]);
  });
});
