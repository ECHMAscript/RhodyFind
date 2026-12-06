// Opening hours as times for each day of the week, so a page can say "Open now"
// and Emily can answer "is High 1 open at 1 a.m.?" from the same data.

/** Minutes after midnight; a close past 24:00 runs into the next day. */
type Span = [open: number, close: number];
const h = (hh: number, mm = 0) => hh * 60 + mm;
// Opening hours by weekday (0 = Sunday), structured from the places' pages
// (src/data/places/details/, which cite each source). Places whose hours are
// unclear there are left out, and Emily says she doesn't know.
const week = (
  sun: Span | null,
  mon: Span | null,
  tue: Span | null,
  wed: Span | null,
  thu: Span | null,
  fri: Span | null,
  sat: Span | null,
) => [sun, mon, tue, wed, thu, fri, sat];
export const HOURS: Record<string, (Span | null)[]> = {
  'taste-of-korea': week([h(13), h(21)], [h(11), h(21)], [h(11), h(21)], [h(11), h(21)], [h(11), h(21)], [h(11), h(21)], [h(13), h(21)]),
  'high-1': week([h(11), h(24)], [h(11), h(24)], [h(11), h(24)], [h(11), h(24)], [h(11), h(24)], [h(11), h(26)], [h(11), h(26)]),
  'kingston-pizza': week(...(Array(7).fill([h(11), h(23)]) as [Span, Span, Span, Span, Span, Span, Span])),
  'emporium-paid-lot': week(...(Array(7).fill([0, h(24)]) as [Span, Span, Span, Span, Span, Span, Span])),
  // Health Services' academic-year clinic hours (src/data/healthServices.ts has the full calendar).
  'health-services': week([h(10), h(16)], [h(8), h(20)], [h(8), h(20)], [h(8), h(20)], [h(8), h(20)], [h(8), h(20)], [h(10), h(16)]),
};

/** Whether a place is open at a weekday and minute: true, false, or undefined (unknown). */
export function openAt(placeId: string, day: number, minute: number): { open: boolean; until?: number } | undefined {
  const spans = HOURS[placeId];
  if (!spans) return undefined;
  const today = spans[day];
  if (today && minute >= today[0] && minute < today[1]) return { open: true, until: today[1] };
  // Still open from last night (High 1 until 2 a.m.).
  const before = spans[(day + 6) % 7];
  if (before && before[1] > h(24) && minute < before[1] - h(24)) return { open: true, until: before[1] - h(24) };
  return { open: false };
}
