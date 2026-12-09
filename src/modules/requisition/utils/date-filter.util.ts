const MANILA_OFFSET = "+08:00";

/** Interprets an input[type=date] value as midnight in the app's Manila timezone. */
export function startOfManilaDay(date: string): Date {
  return new Date(`${date}T00:00:00${MANILA_OFFSET}`);
}

/** Returns the exclusive boundary after the supplied Manila calendar date. */
export function startOfNextManilaDay(date: string): Date {
  const nextDay = startOfManilaDay(date);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  return nextDay;
}
