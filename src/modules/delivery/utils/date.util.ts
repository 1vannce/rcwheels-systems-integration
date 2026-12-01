// Client-safe date formatting for delivery screens, in Manila time.
const dateTime = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "2-digit",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

export function formatDateTime(value: Date): string {
  return dateTime.format(new Date(value));
}

const date = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  timeZone: "Asia/Manila",
});

/** A calendar date, without the time: an expected delivery date. */
export function formatDate(value: Date): string {
  return date.format(new Date(value));
}
