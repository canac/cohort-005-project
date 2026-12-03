import { catalogHref, searchWords, type CatalogFilters } from "./filters";

export type SearchSuggestion = { label: string; href: string };

function suggest(label: string, filters: CatalogFilters): SearchSuggestion {
  return { label, href: catalogHref(filters) };
}

export function suggestOtherSearches(
  filters: CatalogFilters
): SearchSuggestion[] {
  const { search, category } = filters;
  if (search === null && category === null) return [];

  const suggestions: SearchSuggestion[] = [];
  const words = searchWords(search);
  if (words.length > 1) {
    for (const word of words) {
      suggestions.push(suggest(`“${word}”`, { search: word, category }));
    }
  }
  if (search !== null && category !== null) {
    suggestions.push(
      suggest(`“${search}” in all categories`, { search, category: null })
    );
  }
  suggestions.push(suggest("All courses", { search: null, category: null }));
  return suggestions;
}
