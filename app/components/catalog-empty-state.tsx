import { Link } from "react-router";
import { BookOpen } from "lucide-react";
import { suggestOtherSearches } from "~/modules/course-catalog";

type CatalogEmptyStateProps = {
  search: string | null;
  category: string | null;
};

export function CatalogEmptyState({
  search,
  category,
}: CatalogEmptyStateProps) {
  const suggestions = suggestOtherSearches({ search, category });

  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <BookOpen className="mb-4 size-12 text-muted-foreground/50" />
      <h2 className="text-lg font-medium">
        {search ? `No courses match “${search}”` : "No courses found"}
      </h2>
      {suggestions.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">
          No published courses are available yet.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different search:
          </p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2">
            {suggestions.map((suggestion) => (
              <li key={suggestion.href}>
                <Link
                  to={suggestion.href}
                  className="inline-flex items-center rounded-full border px-3 py-1 text-sm hover:bg-muted"
                >
                  {suggestion.label}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
