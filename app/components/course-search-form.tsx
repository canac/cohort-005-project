import { useEffect, useRef, type ChangeEvent, type FormEvent } from "react";
import { Form, useSubmit } from "react-router";
import { Search } from "lucide-react";
import {
  parseCatalogFilters,
  type CatalogCategory,
  type CatalogFilters,
} from "~/modules/course-catalog";

const TYPING_DEBOUNCE_MS = 300;

type CourseSearchFormProps = {
  search: string | null;
  category: string | null;
  categories: CatalogCategory[];
};

function formParams(form: HTMLFormElement) {
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") params.append(name, value);
  }
  return params;
}

function useDebouncedSubmit() {
  const submit = useSubmit();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSent = useRef<CatalogFilters | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const cancel = () => clearTimeout(timer.current);
  const recordSent = (form: HTMLFormElement) => {
    lastSent.current = parseCatalogFilters(formParams(form));
  };
  const schedule = (
    form: HTMLFormElement | null,
    delay: number,
    replace: boolean
  ) => {
    cancel();
    if (!form) return;
    timer.current = setTimeout(() => {
      recordSent(form);
      submit(form, { replace });
    }, delay);
  };
  return { schedule, cancel, recordSent, lastSent };
}

/**
 * Keeps a field showing the URL's value, except while the person is typing
 * past the value this form itself just sent.
 */
function useSyncWithUrl<T extends HTMLInputElement | HTMLSelectElement>(
  value: string,
  sentValue: () => string | null | undefined
) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const field = ref.current;
    if (!field || field.value === value) return;
    const typingPastOwnSubmit =
      field === document.activeElement && (sentValue() ?? "") === value;
    if (!typingPastOwnSubmit) field.value = value;
    // sentValue reads a ref, so only a new URL value should re-run this.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [value]);
  return ref;
}

const fieldClass =
  "h-10 rounded-md border border-input bg-background text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function useLiveSearch(filters: CatalogFilters) {
  const { schedule, cancel, recordSent, lastSent } = useDebouncedSubmit();
  const searchIsInHistory = filters.search !== null;
  return {
    inputRef: useSyncWithUrl<HTMLInputElement>(
      filters.search ?? "",
      () => lastSent.current?.search
    ),
    selectRef: useSyncWithUrl<HTMLSelectElement>(
      filters.category ?? "",
      () => lastSent.current?.category
    ),
    onSubmit: (event: FormEvent<HTMLFormElement>) => {
      cancel();
      recordSent(event.currentTarget);
    },
    onType: (event: ChangeEvent<HTMLInputElement>) =>
      schedule(event.currentTarget.form, TYPING_DEBOUNCE_MS, searchIsInHistory),
    onPickCategory: (event: ChangeEvent<HTMLSelectElement>) =>
      schedule(event.currentTarget.form, 0, false),
  };
}

export function CourseSearchForm({
  search,
  category,
  categories,
}: CourseSearchFormProps) {
  const live = useLiveSearch({ search, category });

  return (
    <Form
      method="get"
      onSubmit={live.onSubmit}
      className="mb-8 flex flex-col gap-4 sm:flex-row"
    >
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={live.inputRef}
          type="search"
          name="q"
          aria-label="Search courses"
          defaultValue={search ?? ""}
          placeholder="Search courses..."
          onChange={live.onType}
          className={`${fieldClass} w-full pl-10 pr-4 placeholder:text-muted-foreground`}
        />
      </div>
      <select
        ref={live.selectRef}
        name="category"
        aria-label="Category"
        defaultValue={category ?? ""}
        onChange={live.onPickCategory}
        className={`${fieldClass} px-3`}
      >
        <option value="">All Categories</option>
        {categories.map((cat) => (
          <option key={cat.id} value={cat.slug}>
            {cat.name}
          </option>
        ))}
      </select>
    </Form>
  );
}
