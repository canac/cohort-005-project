import { describe, it, expect } from "vitest";
import { suggestOtherSearches } from "../index";

describe("suggestOtherSearches", () => {
  it("suggests nothing when no search or category is set", () => {
    expect(suggestOtherSearches({ search: null, category: null })).toEqual([]);
  });

  it("suggests all courses after a one-word search", () => {
    expect(suggestOtherSearches({ search: "react", category: null })).toEqual([
      { label: "All courses", href: "/courses" },
    ]);
  });

  it("suggests each word on its own after a several-word search", () => {
    expect(
      suggestOtherSearches({ search: "react  hooks React", category: null })
    ).toEqual([
      { label: "“react”", href: "/courses?q=react" },
      { label: "“hooks”", href: "/courses?q=hooks" },
      { label: "All courses", href: "/courses" },
    ]);
  });

  it("keeps the category on each word, and offers all categories", () => {
    expect(
      suggestOtherSearches({ search: "css grid", category: "design" })
    ).toEqual([
      { label: "“css”", href: "/courses?q=css&category=design" },
      { label: "“grid”", href: "/courses?q=grid&category=design" },
      {
        label: "“css grid” in all categories",
        href: "/courses?q=css+grid",
      },
      { label: "All courses", href: "/courses" },
    ]);
  });

  it("suggests all courses when only a category is set", () => {
    expect(suggestOtherSearches({ search: null, category: "design" })).toEqual([
      { label: "All courses", href: "/courses" },
    ]);
  });
});
