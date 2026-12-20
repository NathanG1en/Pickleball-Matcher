"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDownIcon, SearchIcon, PinIcon } from "@/components/ui/icons";

export interface FilterablePlayerOption {
  readonly id: string;
  readonly name: string;
  readonly disabled?: boolean;
  readonly selectedElsewhere?: boolean;
  readonly isPinned?: boolean;
}

export interface FilterablePlayerSelectProps {
  readonly ariaLabel: string;
  readonly placeholder?: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly options: readonly FilterablePlayerOption[];
  readonly disabled?: boolean;
  readonly sizeVariant?: "sm" | "md";
  readonly className?: string;
  readonly dataTestId?: string;
  readonly initialOpen?: boolean;
}

export function FilterablePlayerSelect({
  ariaLabel,
  placeholder = "Select Player...",
  value,
  onChange,
  options,
  disabled = false,
  sizeVariant = "md",
  className = "",
  dataTestId,
  initialOpen = false,
}: FilterablePlayerSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const [isOpen, setIsOpen] = useState(initialOpen);
  const [searchQuery, setSearchQuery] = useState("");

  const uniqueOptions = useMemo(() => {
    const seen = new Set<string>();
    return options.filter((opt) => {
      if (!opt.id || seen.has(opt.id)) return false;
      seen.add(opt.id);
      return true;
    });
  }, [options]);

  const selectedOption = useMemo(
    () => uniqueOptions.find((opt) => opt.id === value),
    [uniqueOptions, value],
  );

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return uniqueOptions;
    return uniqueOptions.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        Boolean(opt.selectedElsewhere && "(selected)".includes(q)),
    );
  }, [uniqueOptions, searchQuery]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearchQuery("");
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        setSearchQuery("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // Focus search input when popover opens
  useEffect(() => {
    if (isOpen) {
      // Small tick to ensure element is rendered
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 10);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const handleSelectOption = (optionId: string) => {
    onChange(optionId);
    setIsOpen(false);
    setSearchQuery("");
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${className}`}
      data-options={JSON.stringify(
        uniqueOptions.map((o) => ({ id: o.id, name: o.name, isPinned: Boolean(o.isPinned) })),
      )}
    >
      {/* Styled Combobox Trigger Button */}
      <button
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={ariaLabel}
        data-testid={dataTestId}
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setIsOpen((prev) => {
              if (prev) {
                setSearchQuery("");
                return false;
              }
              return true;
            });
          }
        }}
        className={`w-full flex items-center justify-between text-left rounded-xl border-2 border-black bg-white font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20 ${
          sizeVariant === "sm" ? "px-3 py-1.5 text-sm" : "px-3.5 py-2 text-sm"
        } ${
          disabled
            ? "opacity-50 cursor-not-allowed"
            : "cursor-pointer hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5"
        }`}
      >
        <span
          className={`truncate flex items-center gap-1.5 ${
            selectedOption ? "text-black font-black" : "text-neutral-600 font-semibold"
          }`}
        >
          <span>{selectedOption ? selectedOption.name : placeholder}</span>
          {selectedOption?.isPinned && (
            <span
              data-testid="black-pin-icon"
              className="inline-flex items-center justify-center p-0.5 rounded bg-black text-[#ccff00] shrink-0"
              title="Pinned player"
              aria-label="Pinned"
            >
              <PinIcon className="w-2.5 h-2.5" filled={true} />
            </span>
          )}
        </span>
        <ChevronDownIcon
          className={`h-4 w-4 shrink-0 ml-2 mr-1 text-neutral-600 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={`${ariaLabel} options`}
          className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-[20px] border-[2.5px] border-black bg-[#FFFDF6] p-2 space-y-2 dropdown-animate"
        >
          {/* Search Filter Input inside Dropdown */}
          <div className="relative">
            <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-600 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Filter players..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setIsOpen(false);
                  setSearchQuery("");
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const firstValid = filteredOptions.find((opt) => !opt.disabled);
                  if (firstValid) {
                    handleSelectOption(firstValid.id);
                  }
                }
              }}
              aria-label={`Filter ${ariaLabel} options`}
              data-testid="filterable-select-search"
              className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-black text-base font-semibold focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20 bg-neutral-50"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear filter"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-600 hover:text-black font-black text-xs p-0.5 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-48 overflow-y-auto space-y-1">
            {value && (
              <button
                type="button"
                onClick={() => handleSelectOption("")}
                className="w-full text-left px-2 py-1 text-xs font-semibold text-neutral-600 hover:bg-[#F0EEE7] rounded-lg cursor-pointer transition-colors"
              >
                Clear selection
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div className="py-3 text-center text-xs text-neutral-600 font-semibold italic">
                No players found matching &quot;{searchQuery}&quot;
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.id === value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    data-testid={`player-option-${opt.id}`}
                    onClick={() => {
                      if (!opt.disabled) {
                        handleSelectOption(opt.id);
                      }
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-left transition-colors ${
                      opt.disabled
                        ? "opacity-40 cursor-not-allowed bg-neutral-50 text-neutral-600"
                        : isSelected
                        ? "bg-[#ccff00] text-black border border-black cursor-pointer font-black"
                        : "hover:bg-[#F0EEE7] active:bg-[#EAE5D9] cursor-pointer text-black"
                    }`}
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <span>{opt.name}</span>
                      {opt.isPinned && (
                        <span
                          data-testid="black-pin-icon"
                          className="inline-flex items-center justify-center p-0.5 rounded bg-black text-[#ccff00] shrink-0"
                          title="Pinned player"
                          aria-label="Pinned"
                        >
                          <PinIcon className="w-2.5 h-2.5" filled={true} />
                        </span>
                      )}
                    </span>
                    <span className="text-xs font-semibold shrink-0 ml-2">
                      {opt.selectedElsewhere || opt.disabled ? "(Selected)" : isSelected ? "✓" : ""}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
