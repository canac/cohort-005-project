import { MAX_NOTE_LENGTH } from "~/lib/notes";

export type NoteDraft = {
  length: number;
  limit: number;
  tooLong: boolean;
  canSave: boolean;
};

// Mirrors the save-note schema, which trims before it checks the length, so
// the button never offers a save the server will turn down.
export function describeDraft(body: string): NoteDraft {
  const trimmed = body.trim().length;
  const tooLong = trimmed > MAX_NOTE_LENGTH;
  return {
    length: body.length,
    limit: MAX_NOTE_LENGTH,
    tooLong,
    canSave: trimmed > 0 && !tooLong,
  };
}
