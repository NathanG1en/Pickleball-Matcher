"use client";

import React, { useState } from "react";
import Link from "next/link";
import { SearchIcon, UsersIcon, XIcon } from "@/components/ui/icons";

export function HomeSearchBar() {
  const [scope, setScope] = useState<"groups" | "players">("groups");
  const [query, setQuery] = useState("");

  const isGroups = scope === "groups";
  const actionPath = isGroups ? "/players/groups" : "/players/find";
  const placeholder = isGroups
    ? "Search public groups by name..."
    : "Search players by name or @username...";
  const browseText = isGroups ? "Browse all groups →" : "Browse all players →";

  return (
    <div
      data-testid="home-search-bar"
      className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 sm:p-6 flex flex-col justify-between h-full"
    >
      <div>
        {/* Header with Title & Scope Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#ccff00] border-2 border-black flex items-center justify-center shadow-[1.5px_1.5px_0px_0px_#000] shrink-0">
              <SearchIcon className="w-4 h-4 text-black" />
            </span>
            <div>
              <h3 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-tight">
                Find Groups and Players
              </h3>
            </div>
          </div>

          {/* Scope Toggle Pills */}
          <div
            role="tablist"
            aria-label="Search scope"
            className="flex items-center gap-1 p-1 rounded-xl bg-black/5 border border-black/10 select-none"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isGroups}
              onClick={() => setScope("groups")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                isGroups
                  ? "bg-black text-[#ccff00] shadow-[1.5px_1.5px_0px_0px_#000]"
                  : "text-neutral-700 hover:text-black hover:bg-white"
              }`}
            >
              Groups
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isGroups}
              onClick={() => setScope("players")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                !isGroups
                  ? "bg-black text-[#ccff00] shadow-[1.5px_1.5px_0px_0px_#000]"
                  : "text-neutral-700 hover:text-black hover:bg-white"
              }`}
            >
              Players
            </button>
          </div>
        </div>

        {/* Search Input Form */}
        <form action={actionPath} method="GET" className="mt-4 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-500">
              {isGroups ? <UsersIcon className="w-4 h-4" /> : <SearchIcon className="w-4 h-4" />}
            </span>
            <input
              type="text"
              name="q"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              aria-label={isGroups ? "Search public groups" : "Search players"}
              className="w-full pl-10 pr-9 py-2.5 bg-white border-2 border-black rounded-xl text-sm font-bold text-black placeholder-neutral-400 shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:shadow-[3px_3px_0px_0px_#000] transition-shadow"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-500 hover:text-black cursor-pointer"
              >
                <XIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer shrink-0"
          >
            Search
          </button>
        </form>
      </div>

      {/* Footer contextual browse link */}
      <div className="mt-4 pt-3 border-t border-black/10 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <span className="text-neutral-500">
          {isGroups
            ? "Looking for recurring games or open sessions?"
            : "Looking for partners or community members?"}
        </span>
        <Link
          href={actionPath}
          className="text-black hover:underline inline-flex items-center gap-1"
        >
          {browseText}
        </Link>
      </div>
    </div>
  );
}
