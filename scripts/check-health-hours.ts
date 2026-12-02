// Checks Health Services' live hours across school days, weekends, holidays and the winter break.
// Run: npx tsx scripts/check-health-hours.ts
import { SERVICES, statusOf } from '../src/data/healthServices';

const at = (iso: string) => Date.parse(iso); // times given in campus time (-05:00 in winter)
const svc = (id: string) => SERVICES.find((s) => s.id === id)!;
let failures = 0;
const check = (when: string, id: string, expectOpen: boolean, expectText?: RegExp) => {
  const s = statusOf(svc(id), at(when));
  const ok = s.open === expectOpen && (!expectText || expectText.test(s.text));
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${when} ${id}: ${s.open ? 'open' : 'closed'}, "${s.text}" (${s.kind})`);
  if (!ok) failures++;
};
check('2026-12-02T14:00:00-05:00', 'clinic', true, /until 8 PM/); // Wed, school year
check('2026-12-02T19:30:00-05:00', 'clinic', true, /Closes soon/); // last hour
check('2026-12-02T21:00:00-05:00', 'clinic', false, /tomorrow at 8 AM/);
check('2026-12-05T11:00:00-05:00', 'clinic', true, /until 4 PM/); // Saturday, urgent care
check('2026-12-05T11:00:00-05:00', 'xray', false, /Mon at 9 AM/); // X-ray closed weekends
check('2026-12-22T09:00:00-05:00', 'pharmacy', true, /until 4 PM/); // special day 8-4
check('2026-12-24T10:00:00-05:00', 'clinic', false, /Mon at 8 AM/); // closed 24-26, next is Mon Dec 28
check('2026-12-28T10:00:00-05:00', 'clinic', true, /until 3:30 PM/); // winter break weekday
check('2027-01-01T10:00:00-05:00', 'clinic', false); // New Year's Day
check('2027-01-02T12:00:00-05:00', 'clinic', false, /Mon at 8 AM/); // break weekend
check('2027-01-18T10:00:00-05:00', 'clinic', false, /tomorrow at 8 AM/); // MLK Day
check('2027-01-26T10:00:00-05:00', 'clinic', true, /until 8 PM/); // spring classes begin
process.exit(failures ? 1 : 0);
