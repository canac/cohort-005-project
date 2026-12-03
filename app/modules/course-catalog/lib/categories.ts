import { asc } from "drizzle-orm";
import { categories } from "~/db/schema";
import type { Db } from "./find-courses";

export type CatalogCategory = { id: number; name: string; slug: string };

export function listCategories(database: Db): CatalogCategory[] {
  return database
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .orderBy(asc(categories.name))
    .all();
}
