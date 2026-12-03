import { db } from "~/db";
import { listCategories } from "./lib/categories";
import { parseCatalogFilters } from "./lib/filters";
import { findPublishedCourses, type Db } from "./lib/find-courses";

export { CATALOG_PAGE_SIZE } from "./lib/find-courses";

/**
 * The course catalogue bound to a database. The app uses `courseCatalog`,
 * which reads the app database; tests build their own against a test
 * database.
 */
export function createCourseCatalog(database: Db) {
  return {
    /**
     * Published courses matching the `q` and `category` search params,
     * newest first, at most `CATALOG_PAGE_SIZE`. Every word of `q` must
     * appear somewhere in the title or the description, in any order and
     * any case; `%` and `_` match themselves. A blank `q` or `category`
     * counts as unset. Returns the parsed filters alongside the courses.
     */
    search(params: URLSearchParams) {
      const filters = parseCatalogFilters(params);
      return { filters, courses: findPublishedCourses(database, filters) };
    },
    /** Every category a search can filter by, by name. */
    categories() {
      return listCategories(database);
    },
  };
}

// Pure so a route importing this only for its loader doesn't pull the
// database into the client bundle (see `~/db`).
export const courseCatalog = /* @__PURE__ */ createCourseCatalog(db);
