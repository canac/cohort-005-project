import { z } from "zod";

export type CatalogFilters = {
  search: string | null;
  category: string | null;
};

const optionalText = z
  .string()
  .nullish()
  .transform((value) => {
    const trimmed = value?.trim() ?? "";
    return trimmed === "" ? null : trimmed;
  });

const filtersSchema = z.object({ q: optionalText, category: optionalText });

export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  const { q, category } = filtersSchema.parse({
    q: params.get("q"),
    category: params.get("category"),
  });
  return { search: q, category };
}

export function searchWords(search: string | null): string[] {
  if (search === null) return [];
  const words = search.split(/\s+/);
  const seen = new Set<string>();
  return words.filter((word) => {
    const key = word.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function catalogHref(filters: CatalogFilters): string {
  const params = new URLSearchParams();
  if (filters.search !== null) params.set("q", filters.search);
  if (filters.category !== null) params.set("category", filters.category);
  const query = params.toString();
  return query === "" ? "/courses" : `/courses?${query}`;
}
