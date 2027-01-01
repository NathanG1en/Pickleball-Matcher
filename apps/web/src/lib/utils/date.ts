/**
 * Formats a session date using the current runtime’s timezone as "MMM D, YYYY".
 * Use in client components; server components should render ClientDate instead.
 */
export function formatSessionDate(date: Date | string | number): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Formats a date as local YYYY-MM-DD for HTML <input type="date">.
 */
export function toLocalDateInputValue(date: Date | string | number = new Date()): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Builds a Date on the selected local YYYY-MM-DD calendar day using the
 * time-of-day from `referenceDate` (clamped to now if the selected day is today).
 */
export function buildSessionDateFromInput(
  dateInput: string,
  referenceDate: Date | string | number = new Date(),
): Date | null {
  const parts = dateInput.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return null;
  const [year, month, day] = parts;
  const ref = typeof referenceDate === "string" || typeof referenceDate === "number"
    ? new Date(referenceDate)
    : referenceDate;
  const now = new Date();
  const hours = !isNaN(ref.getTime()) ? ref.getHours() : now.getHours();
  const minutes = !isNaN(ref.getTime()) ? ref.getMinutes() : now.getMinutes();
  const seconds = !isNaN(ref.getTime()) ? ref.getSeconds() : now.getSeconds();
  const candidate = new Date(year, month - 1, day, hours, minutes, seconds);
  if (isNaN(candidate.getTime())) return null;
  if (dateInput === toLocalDateInputValue(now) && candidate.getTime() > now.getTime()) {
    return now;
  }
  return candidate;
}

