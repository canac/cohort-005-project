import { describe, it, expect } from "vitest";
import { parseCatalogFilters } from "../index";

describe("parseCatalogFilters", () => {
  it("trims each filter", () => {
    expect(
      parseCatalogFilters(new URLSearchParams({ q: " css ", category: " a " }))
    ).toEqual({ search: "css", category: "a" });
  });

  it("counts a blank or missing filter as unset", () => {
    expect(parseCatalogFilters(new URLSearchParams({ q: "  " }))).toEqual({
      search: null,
      category: null,
    });
  });
});
