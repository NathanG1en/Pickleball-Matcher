import type { Href } from "expo-router";

// The checked-in route types are only refreshed by `expo start`, so the address is typed here.
export const RECAP_ROUTE = "/recap" as Href;
/** Opened from Home, the book has no back button to Profile. */
export const RECAP_ROUTE_FROM_HOME = "/recap?from=home" as Href;
