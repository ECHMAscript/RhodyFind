import type { IconName } from './locations';

/**
 * URI Health Services (Dr. Pauline B. Wood Health Services, Potter Building):
 * the public information on web.uri.edu/healthservices, read Dec 2, 2026.
 * Hours change with the calendar; the page always links to the official hours.
 */

export const HS = {
  name: 'URI Health Services',
  fullName: 'Dr. Pauline B. Wood Health Services',
  building: 'Potter Building',
  address: '6 Butterfield Road, Kingston, RI 02881',
  placeId: 'health-services',
  phone: '401-874-2246',
  email: 'health@uri.edu',
  fax: '401-874-9110',
  portal: 'https://uri.medicatconnect.com/auth.aspx',
  site: 'https://web.uri.edu/healthservices/',
  hoursPage: 'https://web.uri.edu/healthservices/about/hours/',
  pay: 'https://uri.estore.flywire.com/products?storeCatalog=4676',
  forms: 'https://web.uri.edu/healthservices/forms/',
  ems: 'https://web.uri.edu/ems/',
  mentalHealth: 'https://web.uri.edu/healthservices/mental-health-and-wellness/',
  /** From the About page. */
  stats: [
    { value: '200+', label: 'appointments a day' },
    { value: '80%', label: 'seen the same day' },
    { value: '8', label: 'providers on staff' },
  ],
  accreditation: 'Accredited by The Joint Commission; member of the American College Health Association',
} as const;

// ---------------------------------------------------------------- Hours

/** Minutes after midnight. */
type Span = [open: number, close: number];
const h = (hh: number, mm = 0) => hh * 60 + mm;

export type ServiceId = 'clinic' | 'appointments' | 'pharmacy' | 'lab' | 'xray' | 'immunizations';

export type Service = {
  id: ServiceId;
  name: string;
  icon: IconName;
  phone: string;
  /** Academic-year hours (September to May). */
  weekday: Span;
  weekend?: Span;
  /** What weekend hours cover, when that's narrower. */
  weekendNote?: string;
  /** Winter and summer break, Monday to Friday; closed weekends and holidays. */
  breakWeekday?: Span;
  note?: string;
  url: string;
};

const BREAK: Span = [h(8), h(15, 30)];

export const SERVICES: Service[] = [
  {
    id: 'clinic',
    name: 'Front desk & nursing',
    icon: 'hospital-building',
    phone: '401-874-2246',
    weekday: [h(8), h(20)],
    weekend: [h(10), h(16)],
    weekendNote: 'Urgent care only',
    breakWeekday: BREAK,
    url: 'https://web.uri.edu/healthservices/about/hours/',
  },
  {
    id: 'appointments',
    name: 'Appointments',
    icon: 'stethoscope',
    phone: '401-874-2246',
    weekday: [h(9), h(19, 30)],
    weekend: [h(12), h(16)],
    weekendNote: 'Physician services',
    breakWeekday: BREAK,
    url: 'https://web.uri.edu/healthservices/medical-care/',
  },
  {
    id: 'pharmacy',
    name: 'Pharmacy',
    icon: 'pill',
    phone: '401-874-4775',
    weekday: [h(8, 30), h(20)],
    weekend: [h(12, 30), h(16)],
    breakWeekday: BREAK,
    url: 'https://web.uri.edu/healthservices/medical-care/pharmacy-services/',
  },
  {
    id: 'lab',
    name: 'Lab',
    icon: 'test-tube',
    phone: '401-874-2492',
    weekday: [h(8), h(19, 30)],
    weekend: [h(12, 30), h(16)],
    breakWeekday: BREAK,
    note: 'The lab’s own page says it opens at 8:30 on weekdays.',
    url: 'https://web.uri.edu/healthservices/medical-care/lab-and-x-ray-services/',
  },
  {
    id: 'xray',
    name: 'X-ray',
    icon: 'radiology-box',
    phone: '401-874-4770',
    weekday: [h(9), h(18)],
    url: 'https://web.uri.edu/healthservices/medical-care/lab-and-x-ray-services/',
  },
  {
    id: 'immunizations',
    name: 'Immunizations',
    icon: 'needle',
    phone: '401-874-4612',
    weekday: [h(8), h(16)],
    url: 'https://web.uri.edu/healthservices/medical-care/immunizations/',
  },
];

/**
 * Days that differ from the usual week. From the December 2026 hours
 * calendar, the posted break schedule, and URI's academic calendar (spring
 * classes begin Jan 26, 2027). Values: hours for the whole building that
 * day, or null for closed.
 */
const BREAK_START = '2026-12-22';
const BREAK_END = '2027-01-25';
const SPECIAL_DAYS: Record<string, Span | null> = {
  '2026-12-22': [h(8), h(16)],
  '2026-12-23': [h(8), h(16)],
  '2026-12-24': null,
  '2026-12-25': null,
  '2026-12-26': null,
  '2027-01-01': null, // New Year's Day
  '2027-01-18': null, // Martin Luther King Jr. Day
};

// Campus time (Kingston, RI), whatever the viewer's time zone.
const parts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
export function campusNow(at = Date.now()) {
  const p = Object.fromEntries(parts.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  const weekend = p.weekday === 'Sat' || p.weekday === 'Sun';
  return { date, weekday: p.weekday as string, weekend, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export type DayKind = 'academic' | 'break' | 'special';
/** A service's hours on a campus date (null = closed), and why. */
export function hoursOn(s: Service, date: string, weekend: boolean): { span: Span | null; kind: DayKind; note?: string } {
  if (date in SPECIAL_DAYS) {
    const sp = SPECIAL_DAYS[date];
    // A short special day applies to the services open in a break.
    if (!sp || !s.breakWeekday) return { span: null, kind: 'special' };
    return { span: [Math.max(sp[0], s.weekday[0]), Math.min(sp[1], s.weekday[1])], kind: 'special' };
  }
  if (date >= BREAK_START && date <= BREAK_END) {
    return { span: weekend || !s.breakWeekday ? null : s.breakWeekday, kind: 'break' };
  }
  if (weekend) return { span: s.weekend ?? null, kind: 'academic', note: s.weekendNote };
  return { span: s.weekday, kind: 'academic' };
}

const fmtTime = (m: number) => {
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = ((hh + 11) % 12) + 1;
  return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${hh < 12 ? 'AM' : 'PM'}`;
};
export const spanText = (span: Span | null) => (span ? `${fmtTime(span[0])} – ${fmtTime(span[1])}` : 'Closed');

/** Open right now? With when it closes, or when it next opens (looking a week ahead). */
export function statusOf(s: Service, at = Date.now()): { open: boolean; text: string; kind: DayKind; note?: string } {
  const now = campusNow(at);
  const today = hoursOn(s, now.date, now.weekend);
  if (today.span && now.minutes >= today.span[0] && now.minutes < today.span[1]) {
    const left = today.span[1] - now.minutes;
    return { open: true, text: left <= 60 ? `Closes soon · ${fmtTime(today.span[1])}` : `Open until ${fmtTime(today.span[1])}`, kind: today.kind, note: today.note };
  }
  if (today.span && now.minutes < today.span[0]) return { open: false, text: `Opens today at ${fmtTime(today.span[0])}`, kind: today.kind };
  for (let d = 1; d <= 14; d++) {
    const next = campusNow(at + d * 86_400_000);
    const hrs = hoursOn(s, next.date, next.weekend);
    if (hrs.span) return { open: false, text: `Opens ${d === 1 ? 'tomorrow' : next.weekday} at ${fmtTime(hrs.span[0])}`, kind: today.kind };
  }
  return { open: false, text: 'Closed', kind: today.kind };
}

/** The usual week, for the hours table. */
export const weekTable = (s: Service) => [
  { label: 'Mon – Fri', text: spanText(s.weekday) },
  { label: 'Sat – Sun', text: s.weekend ? `${spanText(s.weekend)}${s.weekendNote ? ` · ${s.weekendNote.toLowerCase()}` : ''}` : 'Closed' },
  { label: 'Breaks', text: s.breakWeekday ? `Mon – Fri ${spanText(s.breakWeekday)}` : 'Check the hours page' },
];

// ---------------------------------------------------------------- Guides

export type Step = { title: string; detail: string };

/** Booking an appointment in the Patient Portal. */
export const BOOK_STEPS: Step[] = [
  { title: 'Open the Patient Portal', detail: 'Go to uri.medicatconnect.com and choose “I have a URI.edu email address” to sign in with your URI account.' },
  { title: 'Get started', detail: 'Click the green “Get Started” button under Health Services.' },
  { title: 'Go to Appointments', detail: 'Select “Appointments” on the portal home page.' },
  { title: 'Pick the care you need', detail: 'Choose the care or service you’re requesting and select Submit.' },
  { title: 'Describe your symptoms', detail: 'Choose your symptoms and type a short reason, for example “Fever for 3 days and runny nose.” Select Submit.' },
  { title: 'Choose a provider', detail: 'Leave “All Providers” for the first opening, or pick someone specific. Select Submit.' },
  { title: 'Pick a time', detail: 'Read the special instructions, then choose one date and time. Booked a day with no openings? It jumps to the next available one.' },
  { title: 'Check your forms', detail: 'Your visit appears under “Upcoming Appointments.” Any forms you need are there and on the Forms tab.' },
];

/** Reserving the private telehealth booth (for a visit with an outside provider). */
export const BOOTH_STEPS: Step[] = [
  { title: 'Open the Patient Portal', detail: 'Choose “I have a URI.edu email address” to sign in.' },
  { title: 'Go to Appointments', detail: 'Click the Appointments tab.' },
  { title: 'Choose the booth', detail: 'Clinic: “URI Health Services.” Reason: “Private Room Reservation – Telehealth Booth.” Select Submit.' },
  { title: 'Pick a time', detail: 'Each reservation is one hour. A confirmation email follows.' },
  { title: 'On the day', detail: 'Bring your own phone or laptop and check in at the front desk. It’s free.' },
];
export const BOOTH_NOTES = [
  'The booth is a private place for an online or phone visit with your own outside provider, not an appointment with URI Health Services.',
  'It isn’t cleaned between users; antibacterial wipes are provided.',
];

/** The new-student requirements, in portal order. */
export const NEW_STUDENT_STEPS: { id: string; title: string; detail: string; who?: string }[] = [
  { id: 'login', title: 'Sign in to the Patient Portal', detail: 'Choose “I have a URI.edu email address,” then “Get Started” under Health Services.' },
  {
    id: 'immunizations',
    title: 'Submit your immunizations',
    detail:
      'Immunizations tab. Rhode Island residents are added automatically; most out-of-state students can use the “Fast and Easy” button. International students, and anyone vaccinated in AK, AR, DC, HI, ME, NH or VT, enter dates by hand.',
  },
  { id: 'uploads', title: 'Upload documents', detail: 'Uploads tab: a photo of your current medications; a physical exam from the last 18 months (recommended); your immunization record if you entered dates by hand.' },
  { id: 'tb', title: 'TB screening', detail: 'Forms tab: TB Screening Questionnaire. If you answer yes to anything, upload a TB Risk Assessment form.', who: 'International students' },
  { id: 'forms', title: 'Complete three forms', detail: 'Forms tab: Health History for New Students, Student and Emergency Contact Form, and Texting Opt-in/Opt-out.' },
  { id: 'insurance', title: 'Add your insurance card', detail: 'Insurance tab: Add New, enter the details and upload photos of the front and back of the card.' },
  { id: 'waiver', title: 'Waive or keep the URI health plan', detail: 'At uri.myahpcare.com. If you do nothing, you’re enrolled in the URI plan.' },
];
export const NEW_STUDENT_NOTES = {
  minutes: 'About 10 to 15 minutes in all.',
  deadline: 'The Fall 2026 deadline (extended to October 31, 2026) has passed. A missed deadline can put a hold on your account that blocks registration, so if you haven’t finished, do it now and call 401-874-2246 with questions.',
  status: 'Don’t call to check your status: watch for email from health@uri.edu or noreply@ahpcare.com, and portal messages.',
  faq: 'https://web.uri.edu/healthservices/wp-content/uploads/sites/1769/FAQs-for-Health-Services-Requirements.pdf',
  page: 'https://web.uri.edu/healthservices/new-student-information/',
};

export const IMMUNIZATIONS = {
  required: [
    { name: 'MMR (measles, mumps, rubella)', dose: 'Two shots, or a positive titer' },
    { name: 'Tdap', dose: 'One dose in your lifetime (a booster every 10 years is recommended)' },
    { name: 'Hepatitis B', dose: 'Three shots, or a positive titer' },
    { name: 'Meningitis (MCV4)', dose: 'One dose in the last five years, if you’re under 22' },
    { name: 'Varicella (chickenpox)', dose: 'Two shots, a positive titer, or a provider’s note of chickenpox after age one' },
  ],
  recommended: [
    { name: 'COVID-19', dose: 'Primary series plus boosters as applicable' },
    { name: 'Meningitis B', dose: 'Two-dose series' },
  ],
  offered:
    'Given here: COVID-19, flu (free in season), Gardasil, hepatitis A and B, meningitis (Menactra, Bexsero, Trumenba), MMR, pneumonia, polio, rabies, Tdap/Td, typhoid and varicella; plus TB skin tests and Quantiferon blood tests.',
  record: 'https://web.uri.edu/healthservices/wp-content/uploads/sites/1769/Immunization-Record-Fall-2026.pdf',
  url: 'https://web.uri.edu/healthservices/medical-care/immunizations/',
};

export const INSURANCE = {
  required: 'Full-time students must have health insurance. The URI Student Health Insurance Plan (UnitedHealthcare StudentResources) is added to your first tuition bill unless you waive it.',
  waiverUrl: 'https://uri.myahpcare.com/waiver',
  waiverDeadline: '2027-01-08',
  waiverLabel: 'Spring 2027 waiver deadline',
  help: '1-844-890-9449',
  rates: [
    { period: 'Annual (Sep 1, 2026 – Aug 31, 2027)', student: 3512 },
    { period: 'Spring (Jan 1 – Aug 31, 2027)', student: 2343 },
  ],
  fee: 'The Health Services Fee (mandatory for full-time students) covers office visits, free or low-cost over-the-counter medicine, free vaccination clinics and health fairs, and URI EMS ambulance service around the clock.',
  dental: 'Optional dental and vision: Delta Dental PPO Plus Premier with DeltaVision 130.',
  url: 'https://web.uri.edu/healthservices/insurance/',
};

export const PHARMACY = {
  points: [
    'For every student who pays the Health Services Fee, whatever their insurance.',
    'Prescription copays are usually $0 to $15. Only URI Student Insurance is billed; you get a receipt for your own insurer.',
    'Some over-the-counter items are free with the Health Fee; the rest are low cost.',
    'Pay with cash, check, Visa, Mastercard, Discover or your RAM Card. Pickup service is available.',
    'You don’t have to fill prescriptions here; CVS, Walgreens and Green Line Apothecary are nearby.',
  ],
  url: 'https://web.uri.edu/healthservices/medical-care/pharmacy-services/',
};

export const LAB_XRAY = {
  lab: 'A licensed lab on site: blood counts, glucose, mono, urinalysis, pregnancy, rapid strep and flu tests, and HIV screening. Other tests go to outside labs.',
  xray: 'Routine X-rays by registered technologists; ultrasound and MRI are referred out.',
  billing: 'Lab and X-ray are billed to your insurance (the URI plan covers most of it); you pay any balance.',
};

/** Outside care when Health Services is closed (Health Services’ community list, dated August 2024). */
export const OUTSIDE_CARE: { name: string; address: string; phone: string; hours: string; er?: boolean }[] = [
  { name: 'South County Hospital Emergency Department', address: '100 Kenyon Ave, Wakefield', phone: '401-788-1430', hours: 'Open 24 hours', er: true },
  { name: 'South County Walk-In', address: '360 Kingstown Rd, Suite 104, Narragansett', phone: '401-789-1086', hours: 'Mon–Fri 9–5 · Sat & holidays 9–2 · arrive an hour before closing' },
  { name: 'CVS MinuteClinic', address: '11 Main St, Wakefield', phone: '401-783-3384', hours: 'Mon–Fri 8–7 · Sat 9–5:30 · Sun 9–4:30' },
  { name: 'Thundermist Health Center', address: '1 River St, Wakefield', phone: '401-783-0523', hours: 'Mon–Thu 8–8 · Fri 9–5 · weekends & holidays 9–5 (walk-in)' },
  { name: 'South County Health Express Care', address: '3461 South County Trail, East Greenwich', phone: '401-471-6740', hours: 'Mon–Fri 8–6 · Sat 8–4 · Sun 8–2' },
  { name: 'Alert Urgent Care', address: '7260 Post Rd, North Kingstown', phone: '833-716-2054', hours: 'Mon–Fri 8–7 · weekends 8–3' },
  { name: 'Charlestown Urgent Care', address: '3769 Old Post Rd, Charlestown', phone: '401-642-9024', hours: 'Mon–Fri 9–6 · weekends 9–3' },
  { name: 'Atmed Treatment Center', address: '5750 Post Rd, East Greenwich', phone: '401-398-8760', hours: 'Mon–Fri 8–8 · weekends 9–5' },
];

export const DIRECTORY: { label: string; phone?: string; email?: string; icon: IconName }[] = [
  { label: 'Appointments & questions', phone: '401-874-2246', icon: 'calendar-clock' },
  { label: 'Pharmacy', phone: '401-874-4775', icon: 'pill' },
  { label: 'Lab', phone: '401-874-2492', icon: 'test-tube' },
  { label: 'X-ray', phone: '401-874-4770', icon: 'radiology-box' },
  { label: 'Immunizations', phone: '401-874-4612', icon: 'needle' },
  { label: 'Director', phone: '401-874-5156', icon: 'account-tie' },
  { label: 'Email', email: 'health@uri.edu', icon: 'email-outline' },
  { label: 'Insurance help (AHP)', phone: '1-844-890-9449', icon: 'shield-check-outline' },
];

export const SOURCES = [
  { label: 'URI Health Services: home, About Us and Contact', url: 'https://web.uri.edu/healthservices/' },
  { label: 'Clinic Hours (with the December 2026 calendar)', url: 'https://web.uri.edu/healthservices/about/hours/' },
  { label: 'How to Schedule an Online Appointment', url: 'https://web.uri.edu/healthservices/how-to-schedule-an-online-appointment/' },
  { label: 'Reserve a Telehealth Booth', url: 'https://web.uri.edu/healthservices/reserve-a-telehealth-booth/' },
  { label: 'New Student Information', url: 'https://web.uri.edu/healthservices/new-student-information/' },
  { label: 'Immunizations', url: 'https://web.uri.edu/healthservices/medical-care/immunizations/' },
  { label: 'Insurance', url: 'https://web.uri.edu/healthservices/insurance/' },
  { label: 'Pharmacy Services', url: 'https://web.uri.edu/healthservices/medical-care/pharmacy-services/' },
  { label: 'Lab and X-ray Services', url: 'https://web.uri.edu/healthservices/medical-care/lab-and-x-ray-services/' },
  { label: 'Community Healthcare Services (list dated August 2024)', url: 'https://web.uri.edu/healthservices/medical-care/community-healthcare-services/' },
  { label: 'URI Academic Calendar (spring classes begin Jan 26, 2027)', url: 'https://web.uri.edu/academic-calendars/' },
];
