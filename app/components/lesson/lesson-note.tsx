import { useState } from "react";
import { useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Textarea } from "~/components/ui/textarea";
import { NotebookPen } from "lucide-react";
import { formatRelativeTime } from "~/lib/utils";
import { noteDraft, type NoteDraft } from "~/modules/lesson-note";
import type { LessonLoaderData } from "./types";

export function LessonNote({ note }: { note: LessonLoaderData["note"] }) {
  const fetcher = useFetcher<{ ok: boolean; error?: string }>();
  const [body, setBody] = useState(note?.body ?? "");
  const isSaving = fetcher.state !== "idle";
  const error = fetcher.data?.error;
  const draft = noteDraft(body);

  return (
    <Card className="mb-8">
      <CardContent className="p-6">
        <NoteHeading />

        <fetcher.Form method="post" className="space-y-2">
          <input type="hidden" name="intent" value="save-note" />
          <Textarea
            name="body"
            rows={4}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Jot down what you want to remember from this lesson..."
            aria-label="Your notes"
          />
          <NoteFooter
            draft={draft}
            isSaving={isSaving}
            error={error}
            updatedAt={note?.updatedAt}
          />
        </fetcher.Form>
      </CardContent>
    </Card>
  );
}

function NoteHeading() {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        <NotebookPen className="size-5 text-primary" />
        <h2 className="text-xl font-semibold">Your notes</h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Only you can read these.
      </p>
    </div>
  );
}

function NoteFooter({
  draft,
  isSaving,
  error,
  updatedAt,
}: {
  draft: NoteDraft;
  isSaving: boolean;
  error: string | undefined;
  updatedAt: string | undefined;
}) {
  return (
    <div className="flex items-center gap-3">
      <Button type="submit" size="sm" disabled={isSaving || !draft.canSave}>
        {isSaving ? "Saving..." : "Save note"}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
      {!error && updatedAt && (
        <span
          suppressHydrationWarning
          className="text-xs text-muted-foreground"
        >
          Last edited {formatRelativeTime(updatedAt)}
        </span>
      )}
      <span
        className={`ml-auto text-xs ${draft.tooLong ? "text-destructive" : "text-muted-foreground"}`}
      >
        {draft.length.toLocaleString("en")} / {draft.limit.toLocaleString("en")}
      </span>
    </div>
  );
}
