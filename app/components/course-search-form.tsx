import { useEffect, useRef } from "react";
import { Form, useSubmit } from "react-router";
import { Search } from "lucide-react";
import type { CatalogCategory } from "~/modules/course-catalog";

const TYPING_DEBOUNCE_MS = 300;

type CourseSearchFormProps = {
  search: string | null;
  category: string | null;
  categories: CatalogCategory[];
};

function useDebouncedSubmit() {
  const submit = useSubmit();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const cancel = () => clearTimeout(timer.current);
  const schedule = (form: HTMLFormElement | null, delay: number) => {
    cancel();
    if (!form) return;
    timer.current = setTimeout(() => submit(form, { replace: true }), delay);
  };
  return { schedule, cancel };
}

function useSyncWhenIdle<T extends HTMLInputElement | HTMLSelectElement>(
  value: string
) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const field = ref.current;
    if (field && field !== document.activeElement) field.value = value;
  }, [value]);
  return ref;
}

const fieldClass =
  "h-10 rounded-md border border-input bg-background text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function CourseSearchForm({
  search,
  category,
  categories,
}: CourseSearchFormProps) {
  const { schedule, cancel } = useDebouncedSubmit();
  const inputRef = useSyncWhenIdle<HTMLInputElement>(search ?? "");
  const selectRef = useSyncWhenIdle<HTMLSelectElement>(category ?? "");

  return (
    <Form
      method="get"
      onSubmit={cancel}
      className="mb-8 flex flex-col gap-4 sm:flex-row"
    >
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          type="search"
          name="q"
          aria-label="Search courses"
          defaultValue={search ?? ""}
          placeholder="Search courses..."
          onChange={(event) =>
            schedule(event.currentTarget.form, TYPING_DEBOUNCE_MS)
          }
          className={`${fieldClass} w-full pl-10 pr-4 placeholder:text-muted-foreground`}
        />
      </div>
      <select
        ref={selectRef}
        name="category"
        aria-label="Category"
        defaultValue={category ?? ""}
        onChange={(event) => schedule(event.currentTarget.form, 0)}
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
