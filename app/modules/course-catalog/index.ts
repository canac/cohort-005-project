import { suggestOtherSearches as suggest } from "./lib/suggestions";
import {
  parseCatalogFilters as parse,
  type CatalogFilters,
} from "./lib/filters";

export type { CatalogCategory } from "./lib/categories";
export type { CatalogFilters } from "./lib/filters";
export type { SearchSuggestion } from "./lib/suggestions";

/**
 * Other catalogue searches to offer when one finds nothing: each word of a
 * several-word search on its own, the same search across all categories when
 * a category is set, and finally every course. Gives nothing when no search
 * or category is set, since then the catalogue itself is empty. Each `href`
 * is a `/courses` URL ready for a link.
 */
export function suggestOtherSearches(filters: CatalogFilters) {
  return suggest(filters);
}

/**
 * The catalogue's reading of the `q` and `category` search params: each
 * trimmed, and blank counts as unset. The server searches with exactly this,
 * so the browser compares against it too.
 */
export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  return parse(params);
}
