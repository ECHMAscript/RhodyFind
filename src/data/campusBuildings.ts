import type { CampusLocation } from './locations';

// More of campus: the buildings that hold classes, the residence halls, and
// offices and student-life buildings, on top of the places in locations.ts.
//
// Positions: OpenStreetMap building outlines, centers (© OpenStreetMap
// contributors, ODbL), read Dec 6, 2026.
// Which buildings hold classes: URI Registration & Records, Classroom
// Directory (web.uri.edu/registration-records/faculty-staff-advisors/classroom-directory/).
// The residence halls: URI Housing, Housing Options (web.uri.edu/housing/housing-options/),
// including whether each is first-year or returning-resident housing.
// Three halls on that list aren't placed: TD Achievement House and University
// Gateway Apartments have no location in OpenStreetMap, and University Village
// Apartments is still being built.
// Offices and student life: buildings whose names say what they are.

type B = Omit<CampusLocation, 'category'>;
const classes = (b: B): CampusLocation => ({ ...b, category: 'academic' });
const dorm = (b: B): CampusLocation => ({ ...b, category: 'residence' });
const office = (b: B): CampusLocation => ({ ...b, category: 'office' });

export const CAMPUS_BUILDINGS: CampusLocation[] = [
  // Classrooms, from the Classroom Directory, not already in locations.ts.
  classes({ id: 'bliss-hall', name: 'Bliss Hall', subtitle: 'Classrooms · Lippitt Rd', lat: 41.48724, lng: -71.52637 }),
  classes({ id: 'davis-hall', name: 'Davis Hall', subtitle: 'Classrooms · Lippitt Rd', lat: 41.48652, lng: -71.5283 }),
  classes({
    id: 'fogarty',
    name: 'Fogarty Health Sciences Center',
    subtitle: 'Classrooms · Lower College Rd',
    lat: 41.48384,
    lng: -71.52855,
  }),
  classes({
    id: 'kirk',
    name: 'Kirk Center for Advanced Technology',
    subtitle: 'Classrooms · Upper College Rd',
    lat: 41.48757,
    lng: -71.52563,
  }),
  classes({ id: 'morrill', name: 'Morrill Science Building', subtitle: 'Classrooms · Lower College Rd', lat: 41.48428, lng: -71.52813 }),
  classes({ id: 'ranger-hall', name: 'Ranger Hall', subtitle: 'Classrooms · Ranger Rd', lat: 41.48538, lng: -71.52732 }),
  classes({ id: 'rodman-hall', name: 'Rodman Hall', subtitle: 'Classrooms · West Alumni Ave', lat: 41.48847, lng: -71.52894 }),
  classes({ id: 'woodward-hall', name: 'Woodward Hall', subtitle: 'Classrooms · East Alumni Ave', lat: 41.48888, lng: -71.52775 }),

  // Residence halls (URI Housing).
  dorm({ id: 'adams-hall', name: 'Adams Hall', subtitle: 'Residence hall · First-year', lat: 41.48455, lng: -71.53221 }),
  dorm({ id: 'aldrich-hall', name: 'Aldrich Hall', subtitle: 'Residence hall · Returning residents', lat: 41.48804, lng: -71.53231 }),
  dorm({ id: 'barlow-hall', name: 'Barlow Hall', subtitle: 'Residence hall · First-year', lat: 41.48362, lng: -71.53194 }),
  dorm({ id: 'bressler-hall', name: 'Bressler Hall', subtitle: 'Residence hall · First-year', lat: 41.4845, lng: -71.53082 }),
  dorm({ id: 'brookside-hall', name: 'Brookside Hall', subtitle: 'Residence hall · Returning residents', lat: 41.48953, lng: -71.53375 }),
  dorm({ id: 'browning-hall', name: 'Browning Hall', subtitle: 'Residence hall · First-year', lat: 41.48542, lng: -71.53226 }),
  dorm({ id: 'burnside-hall', name: 'Burnside Hall', subtitle: 'Residence hall · Returning residents', lat: 41.4882, lng: -71.53289 }),
  dorm({
    id: 'butterfield-hall',
    name: 'Butterfield Hall',
    subtitle: 'Residence hall · First-year',
    lat: 41.48494,
    lng: -71.53141,
    labelSide: 'bottom',
  }),
  dorm({ id: 'coddington-hall', name: 'Coddington Hall', subtitle: 'Residence hall · Returning residents', lat: 41.48771, lng: -71.53332 }),
  dorm({ id: 'dorr-hall', name: 'Dorr Hall', subtitle: 'Residence hall · Returning residents', lat: 41.48712, lng: -71.5333 }),
  dorm({ id: 'eddy-hall', name: 'Eddy Hall', subtitle: 'Residence hall · Returning residents', lat: 41.48544, lng: -71.53305 }),
  dorm({ id: 'ellery-hall', name: 'Ellery Hall', subtitle: 'Residence hall · Returning residents', lat: 41.48672, lng: -71.53337 }),
  dorm({ id: 'fayerweather-hall', name: 'Fayerweather Hall', subtitle: 'Residence hall · First-year', lat: 41.4862, lng: -71.53302 }),
  dorm({ id: 'garrahy-hall', name: 'Garrahy Hall', subtitle: 'Residence hall · Returning residents', lat: 41.49071, lng: -71.53154 }),
  dorm({ id: 'gorham-hall', name: 'Gorham Hall', subtitle: 'Residence hall · First-year', lat: 41.48657, lng: -71.53277 }),
  dorm({ id: 'heathman-hall', name: 'Heathman Hall', subtitle: 'Residence hall · First-year', lat: 41.48965, lng: -71.53175 }),
  dorm({ id: 'hillside-hall', name: 'Hillside Hall', subtitle: 'Residence hall · First-year', lat: 41.48332, lng: -71.53119 }),
  dorm({ id: 'hopkins-hall', name: 'Hopkins Hall', subtitle: 'Residence hall · Returning residents', lat: 41.48696, lng: -71.53211 }),
  dorm({
    id: 'hutchinson-hall',
    name: 'Hutchinson Hall',
    subtitle: 'Residence hall · First-year & returning',
    lat: 41.48659,
    lng: -71.53052,
  }),
  dorm({ id: 'merrow-hall', name: 'Merrow Hall', subtitle: 'Residence hall · First-year & returning', lat: 41.48798, lng: -71.53114 }),
  dorm({ id: 'peck-hall', name: 'Peck Hall', subtitle: 'Residence hall · First-year & returning', lat: 41.48661, lng: -71.53116 }),
  dorm({ id: 'tucker-hall', name: 'Tucker Hall', subtitle: 'Residence hall · First-year & returning', lat: 41.48781, lng: -71.53052 }),
  dorm({ id: 'weldin-hall', name: 'Weldin Hall', subtitle: 'Residence hall · First-year', lat: 41.48383, lng: -71.53286 }),
  dorm({ id: 'wiley-hall', name: 'Wiley Hall', subtitle: 'Residence hall · Returning residents', lat: 41.49023, lng: -71.53227 }),

  // Offices and student life.
  office({ id: 'human-resources', name: 'Human Resources Building', subtitle: 'Office · Lower College Rd', lat: 41.48622, lng: -71.52922 }),
  office({
    id: 'grant-accounting',
    name: 'Research and Grant Accounting',
    subtitle: 'Office · Lower College Rd',
    lat: 41.4856,
    lng: -71.52926,
  }),
  office({
    id: 'parking-services',
    name: 'Parking Services',
    subtitle: 'Parking permits office · Lower College Rd',
    lat: 41.48383,
    lng: -71.52955,
  }),
  office({ id: 'university-police', name: 'University Police', subtitle: 'Campus police · Briar Lane', lat: 41.48329, lng: -71.52458 }),
  office({ id: 'uri-ems', name: 'URI Emergency Medical Services', subtitle: 'URI EMS · Tootell Rd', lat: 41.49113, lng: -71.536 }),
  office({ id: 'alumni-center', name: 'Alumni Center', subtitle: 'Office · Upper College Rd', lat: 41.48491, lng: -71.52554 }),
  office({ id: 'uri-foundation', name: 'URI Foundation', subtitle: 'Office · Upper College Rd', lat: 41.48528, lng: -71.52559 }),
  office({
    id: 'international-center',
    name: 'International Center',
    subtitle: 'International students & scholars · Lower College Rd',
    lat: 41.48325,
    lng: -71.52893,
  }),
  office({ id: 'mallon-outreach', name: 'Mallon Outreach Center', subtitle: 'Office · East Alumni Ave', lat: 41.48886, lng: -71.52595 }),
  office({ id: 'transition-center', name: 'Transition Center', subtitle: 'Office · Lower College Rd', lat: 41.48147, lng: -71.53067 }),
  office({ id: 'child-development', name: 'Child Development Center', subtitle: 'Lower College Rd', lat: 41.48205, lng: -71.53038 }),
  office({
    id: 'mssc',
    name: 'Multicultural Student Services Center',
    subtitle: 'Student life · Lower College Rd',
    lat: 41.48589,
    lng: -71.5294,
    icon: 'account-group',
  }),
  office({
    id: 'womens-center',
    name: 'Women’s Center',
    subtitle: 'Student life · Upper College Rd',
    lat: 41.48163,
    lng: -71.52589,
    icon: 'account-group',
  }),
  office({
    id: 'hillel',
    name: 'Hillel Center',
    subtitle: 'Jewish student life · Quarry Rd',
    lat: 41.48298,
    lng: -71.53239,
    icon: 'account-group',
  }),
  office({
    id: 'catholic-center',
    name: 'Catholic Center',
    subtitle: 'Catholic campus ministry · Chapel Way',
    lat: 41.48669,
    lng: -71.52368,
    icon: 'account-group',
  }),
  office({
    id: 'episcopal-center',
    name: 'Episcopal Center',
    subtitle: 'Campus ministry · Lower College Rd',
    lat: 41.48197,
    lng: -71.52951,
    icon: 'account-group',
  }),
  // Greek life houses (OpenStreetMap names and streets).
  ...(
    [
      ['alpha-chi-delta', 'Alpha Chi Delta', 'Fraternity Circle', 41.48283, -71.53463],
      ['alpha-chi-omega', 'Alpha Chi Omega', 'Fraternity Circle', 41.48177, -71.53153],
      ['alpha-delta-pi', 'Alpha Delta Pi', 'Fraternity Circle', 41.48245, -71.53157],
      ['chi-omega', 'Chi Omega', 'Quarry Rd', 41.48322, -71.53376],
      ['delta-zeta', 'Delta Zeta', 'Fraternity Circle', 41.48204, -71.53347],
      ['kappa-delta', 'Kappa Delta', 'Quarry Rd', 41.48389, -71.53352],
      ['phi-gamma-delta', 'Phi Gamma Delta', 'West Alumni Ave', 41.48867, -71.53006],
      ['phi-sigma-sigma', 'Phi Sigma Sigma', 'Lower College Rd', 41.48283, -71.52905],
      ['sigma-delta-tau', 'Sigma Delta Tau', 'Fraternity Circle', 41.48232, -71.53515],
      ['sigma-kappa', 'Sigma Kappa', 'Fraternity Circle', 41.48219, -71.53414],
      ['theta-chi', 'Theta Chi', 'Fraternity Circle', 41.48192, -71.53269],
      ['theta-delta-chi', 'Theta Delta Chi', 'Fraternity Circle', 41.48266, -71.53333],
      ['zeta-beta-tau', 'Zeta Beta Tau', 'Quarry Rd', 41.48309, -71.53311],
      ['zeta-tau-alpha', 'Zeta Tau Alpha', 'Fraternity Circle', 41.48257, -71.53252],
    ] as const
  ).map(([id, name, street, lat, lng]) => office({ id, name, subtitle: `Greek life house · ${street}`, lat, lng, icon: 'account-group' })),
];

/** Buildings that hold classes but are filed under another kind (the library has classrooms). */
export const ALSO_CLASSES = new Set(['carothers']);

/** The shops and restaurants at the Emporium, on Fortin Road. */
export const EMPORIUM_IDS = new Set(['emporium', 'taste-of-korea', 'high-1', 'albies-place', 'four-seasons', 'kingston-mart', 'cvs']);
