"use client";

import React from "react";
import { SearchIcon, XIcon } from "./icons";

export type SearchBarSize = "sm" | "md" | "lg";

export interface SearchBarProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "type"> {
  /**
   * Visual size preset.
   * - `sm`: Compact inline/filter input without a leading search icon.
   * - `md`: Standard search bar with a 16px leading search icon (Find Groups, modals, pickers).
   * - `lg`: Prominent page-level search bar with a 20px leading search icon (Find Players).
   */
  size?: SearchBarSize;
  /** Controlled search value. */
  value: string;
  /** Optional clear handler. When omitted and `onClear` is not provided, no clear button is rendered. */
  onClear?: () => void;
  /** Accessible label for the clear button. */
  clearAriaLabel?: string;
  /** `data-testid` for the clear button. */
  clearTestId?: string;
  /** Show an inline "Searching…" status indicator on the right side. */
  isLoading?: boolean;
  /** Optional wrapper class name (e.g. `flex-1 min-w-0`). */
  containerClassName?: string;
  /** Override whether the leading `SearchIcon` is rendered. Defaults to `false` for `sm`, `true` for `md`/`lg`. */
  showIcon?: boolean;
}

const INPUT_BASE =
  "w-full border-2 border-black bg-white font-bold text-black placeholder:text-neutral-500 placeholder:font-medium focus:outline-none focus:bg-surface transition-[background-color,box-shadow] disabled:opacity-50 disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden";

const SIZE_STYLES: Record<
  SearchBarSize,
  {
    input: string;
    inputWithIcon: string;
    inputWithoutIcon: string;
    inputRightPad: string;
    iconWrap: string;
    iconSize: string;
    clearBtn: string;
    clearIconSize: string;
  }
> = {
  sm: {
    input: "rounded-lg py-1.5 text-base sm:text-xs shadow-[2px_2px_0px_0px_#000]",
    inputWithIcon: "pl-8",
    inputWithoutIcon: "pl-3",
    inputRightPad: "pr-8",
    iconWrap: "pl-2.5",
    iconSize: "h-3.5 w-3.5",
    clearBtn: "pr-2.5",
    clearIconSize: "h-3.5 w-3.5",
  },
  md: {
    input:
      "rounded-xl py-2.5 text-base sm:text-sm shadow-[2px_2px_0px_0px_#000] focus:shadow-[3px_3px_0px_0px_#000]",
    inputWithIcon: "pl-10",
    inputWithoutIcon: "pl-3.5",
    inputRightPad: "pr-9",
    iconWrap: "pl-3.5",
    iconSize: "h-4 w-4",
    clearBtn: "pr-3",
    clearIconSize: "h-4 w-4",
  },
  lg: {
    input: "rounded-xl py-2.5 sm:py-3 text-base shadow-[3px_3px_0px_0px_#000]",
    inputWithIcon: "pl-10",
    inputWithoutIcon: "pl-4",
    inputRightPad: "pr-9",
    iconWrap: "pl-3.5",
    iconSize: "h-5 w-5",
    clearBtn: "pr-3",
    clearIconSize: "h-4 w-4",
  },
};

export const SearchBar = React.forwardRef<HTMLInputElement, SearchBarProps>(
  (
    {
      size = "md",
      value,
      onClear,
      clearAriaLabel = "Clear search",
      clearTestId,
      isLoading = false,
      containerClassName = "",
      className = "",
      showIcon,
      ...props
    },
    ref,
  ) => {
    const styles = SIZE_STYLES[size];
    const hasIcon = showIcon ?? size !== "sm";
    const showClear = Boolean(value) && Boolean(onClear) && !isLoading;

    return (
      <div className={`relative w-full${containerClassName ? ` ${containerClassName}` : ""}`}>
        {hasIcon && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 flex items-center text-neutral-500 ${styles.iconWrap}`}
          >
            <SearchIcon className={styles.iconSize} />
          </span>
        )}
        <input
          ref={ref}
          type="search"
          autoComplete={props.autoComplete ?? "off"}
          value={value}
          className={`${INPUT_BASE} ${styles.input} ${
            hasIcon ? styles.inputWithIcon : styles.inputWithoutIcon
          } ${isLoading ? "pr-24" : styles.inputRightPad}${className ? ` ${className}` : ""}`}
          {...props}
        />
        {isLoading ? (
          <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-xs font-bold text-neutral-600 motion-safe:animate-pulse">
            Searching…
          </span>
        ) : showClear ? (
          <button
            type="button"
            onClick={onClear}
            aria-label={clearAriaLabel}
            data-testid={clearTestId}
            className={`absolute inset-y-0 right-0 flex items-center text-neutral-600 hover:text-black cursor-pointer ${styles.clearBtn}`}
          >
            <XIcon className={styles.clearIconSize} />
          </button>
        ) : null}
      </div>
    );
  },
);

SearchBar.displayName = "SearchBar";
