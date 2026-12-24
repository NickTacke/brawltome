// whether the visitor's browser writes 9 PM rather than 21:00
export function readIsTwelveHourClock(): boolean {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false
}
