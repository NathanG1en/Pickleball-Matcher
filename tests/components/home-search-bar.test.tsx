import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeSearchBar } from "@/components/home/home-search-bar";

describe("HomeSearchBar", () => {
  it("renders cohesive search bar with scope tabs, input, search button, and browse link", () => {
    const html = renderToStaticMarkup(<HomeSearchBar />);

    expect(html).toContain("Find Groups and Players");
    expect(html).toContain('role="tablist"');
    expect(html).toContain("Groups");
    expect(html).toContain("Players");
    expect(html).toContain('placeholder="Search public groups by name..."');
    expect(html).toContain('action="/players/groups"');
    expect(html).toContain("Search");
    expect(html).toContain("Browse all groups →");
  });
});

