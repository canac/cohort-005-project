import { describeDraft, type NoteDraft } from "./lib/draft";

export type { NoteDraft };

/**
 * What the lesson note editor shows for the text being typed: the character
 * count against the limit, and whether Save is on.
 */
export function noteDraft(body: string): NoteDraft {
  return describeDraft(body);
}
