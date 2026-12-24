"use client";

import { useEffect } from "react";

const OPEN_MENUS = "details[data-player-menu][open]";

/** Closes every open player menu on the roster. */
export function closeAllPlayerMenus() {
  document.querySelectorAll<HTMLDetailsElement>(OPEN_MENUS).forEach((el) => {
    el.removeAttribute("open");
  });
}

/**
 * Opening one player menu closes the others and flips it upward when there is no room below.
 * A click outside or Escape closes them all.
 */
export function handlePlayerMenuToggle(event: React.SyntheticEvent<HTMLDetailsElement>) {
  const details = event.currentTarget;
  if (details.open) {
    document.querySelectorAll<HTMLDetailsElement>(OPEN_MENUS).forEach((el) => {
      if (el !== details) {
        el.removeAttribute("open");
      }
    });
    const menuEl = details.querySelector<HTMLElement>("[data-player-menu-dropdown]");
    if (menuEl) {
      const rect = details.getBoundingClientRect();
      const menuHeight = menuEl.offsetHeight || 260;
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < menuHeight + 16 && rect.top > menuHeight) {
        menuEl.classList.remove("top-full", "mt-1.5", "dropdown-animate");
        menuEl.classList.add("bottom-full", "mb-1.5", "dropdown-animate-up");
      } else {
        menuEl.classList.remove("bottom-full", "mb-1.5", "dropdown-animate-up");
        menuEl.classList.add("top-full", "mt-1.5", "dropdown-animate");
      }
    }
  }
}

/** Closes the player menus on a click outside them or on Escape. */
export function useClosePlayerMenusOnOutsideClick() {
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      document.querySelectorAll<HTMLDetailsElement>(OPEN_MENUS).forEach((el) => {
        if (!el.contains(event.target as Node)) el.removeAttribute("open");
      });
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAllPlayerMenus();
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);
}
