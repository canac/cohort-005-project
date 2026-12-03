import { MAX_NOTE_LENGTH } from "~/lib/notes";

export type NoteDraft = {
  length: number;
  limit: number;
  tooLong: boolean;
  canSave: boolean;
};

/**
 * What the lesson note editor shows for the text being typed: the character
 * count against the limit, and whether Save is on.
 *
 * It counts the trimmed text, like the save-note schema, so the count, the
 * red colour and the Save button all agree with what the server accepts.
 */
export function noteDraft(body: string): NoteDraft {
  const length = body.trim().length;
  const tooLong = length > MAX_NOTE_LENGTH;
  return {
    length,
    limit: MAX_NOTE_LENGTH,
    tooLong,
    canSave: length > 0 && !tooLong,
  };
}
