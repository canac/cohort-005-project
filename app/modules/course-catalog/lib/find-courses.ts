import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import * as schema from "~/db/schema";
import { CourseStatus, categories, courses, users } from "~/db/schema";
import { searchWords, type CatalogFilters } from "./filters";

export type Db = BetterSQLite3Database<typeof schema>;

export const CATALOG_PAGE_SIZE = 50;

function escapeLike(word: string) {
  return word.replace(/[\\%_]/g, "\\$&");
}

function contains(column: SQLiteColumn, word: string): SQL {
  return sql`${column} LIKE ${`%${escapeLike(word)}%`} ESCAPE '\\'`;
}

function wordMatches(word: string): SQL {
  return sql`(${contains(courses.title, word)} OR ${contains(courses.description, word)})`;
}

function whereFilters(filters: CatalogFilters) {
  const conditions = [eq(courses.status, CourseStatus.Published)];
  for (const word of searchWords(filters.search)) {
    conditions.push(wordMatches(word));
  }
  if (filters.category !== null) {
    conditions.push(eq(categories.slug, filters.category));
  }
  return and(...conditions);
}

export function findPublishedCourses(database: Db, filters: CatalogFilters) {
  return database
    .select({
      id: courses.id,
      title: courses.title,
      slug: courses.slug,
      description: courses.description,
      instructorId: courses.instructorId,
      coverImageUrl: courses.coverImageUrl,
      price: courses.price,
      pppEnabled: courses.pppEnabled,
      createdAt: courses.createdAt,
      instructorName: users.name,
      instructorAvatarUrl: users.avatarUrl,
      categoryName: categories.name,
    })
    .from(courses)
    .innerJoin(users, eq(courses.instructorId, users.id))
    .innerJoin(categories, eq(courses.categoryId, categories.id))
    .where(whereFilters(filters))
    .orderBy(desc(courses.createdAt), desc(courses.id))
    .limit(CATALOG_PAGE_SIZE)
    .all();
}
