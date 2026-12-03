import { describe, expect, it } from "vitest";
import { noteDraft } from "../index";
import { MAX_NOTE_LENGTH } from "~/lib/notes";

describe("noteDraft", () => {
  it("counts the characters against the note limit", () => {
    expect(noteDraft("hello")).toEqual({
      length: 5,
      limit: MAX_NOTE_LENGTH,
      tooLong: false,
      canSave: true,
    });
  });

  it("does not offer to save an empty note", () => {
    expect(noteDraft("").canSave).toBe(false);
  });

  it("does not offer to save a note that is only whitespace", () => {
    expect(noteDraft("   \n\t ").canSave).toBe(false);
  });

  it("allows a note exactly at the limit", () => {
    const draft = noteDraft("a".repeat(MAX_NOTE_LENGTH));
    expect(draft.tooLong).toBe(false);
    expect(draft.canSave).toBe(true);
  });

  it("flags a note one character over the limit and will not save it", () => {
    const draft = noteDraft("a".repeat(MAX_NOTE_LENGTH + 1));
    expect(draft.tooLong).toBe(true);
    expect(draft.canSave).toBe(false);
  });

  it("ignores surrounding whitespace when checking the limit, like the server", () => {
    const draft = noteDraft(`  ${"a".repeat(MAX_NOTE_LENGTH)}  `);
    expect(draft.length).toBe(MAX_NOTE_LENGTH + 4);
    expect(draft.tooLong).toBe(false);
    expect(draft.canSave).toBe(true);
  });
});
