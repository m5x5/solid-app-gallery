// Date and time display for the whole gallery. German numeric dates and the
// 24-hour clock ("19.09.2026, 01:29") regardless of the browser's language,
// since the browser default gave "19/09/2026, 01:29:41". Override per
// deployment with VITE_DATE_LOCALE (any BCP 47 tag, e.g. "en-GB").
export const DATE_LOCALE: string = import.meta.env?.VITE_DATE_LOCALE || "de-DE";

function toDate(value: string | number | Date): Date | null {
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

// "19.09.2026, 01:29"
export function formatDateTime(value: string | number | Date): string {
  const d = toDate(value);
  return d
    ? d.toLocaleString(DATE_LOCALE, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
}

// "19.09.2026"
export function formatDate(value: string | number | Date): string {
  const d = toDate(value);
  return d ? d.toLocaleDateString(DATE_LOCALE, { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
}

// "19.09." — day and month only, for dates close to now.
export function formatDayMonth(value: string | number | Date): string {
  const d = toDate(value);
  return d ? d.toLocaleDateString(DATE_LOCALE, { day: "2-digit", month: "2-digit" }) : "";
}

// "01:29"
export function formatTime(value: string | number | Date): string {
  const d = toDate(value);
  return d ? d.toLocaleTimeString(DATE_LOCALE, { hour: "2-digit", minute: "2-digit" }) : "";
}
