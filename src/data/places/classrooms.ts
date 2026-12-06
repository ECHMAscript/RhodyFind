// The general-assignment classrooms in each building and their seats, from URI
// Registration & Records' Classroom Directory, read Dec 6, 2026
// (web.uri.edu/registration-records/faculty-staff-advisors/classroom-directory/).
// Rooms are as the directory lists them ("AUD" is the building's auditorium).
import type { Source } from './types';

export const CLASSROOM_SOURCE: Source = {
  label: 'URI Registration & Records: Classroom Directory (Dec 2026)',
  url: 'https://web.uri.edu/registration-records/faculty-staff-advisors/classroom-directory/',
};

const r = (list: string) =>
  list.split(', ').map((e) => {
    const [room, seats] = e.split(':');
    return { room, seats: Number(seats) };
  });

/** Place id -> its classrooms (room, seats). */
export const CLASSROOMS: Record<string, { room: string; seats: number }[]> = {
  ballentine: r('101:48, 102:44, 105:48, 111:48, 112:48, 113:48, 114:46, 115:67'),
  beaupre: r('100:243, 105:95, 215:32'),
  'bliss-hall': r('110:60, 190:60, 210:48, 240:48, 260:48, 290:48'),
  cbls: r('010:94, 100:319, 152:40, 252:32'),
  chafee: r('219:36, 235:32, 244:48, 251:28, 271:500, 273:83, 275:83, 277:122'),
  'coastal-institute': r('AUD:125'),
  'davis-hall': r('107:28, 109:25'),
  'east-hall': r('AUD:150'),
  edwards: r('AUD:920'),
  'fascitelli-eng': r('010C:72, 025C:72, 040:32, 045:60, 264:25'),
  fogarty: r('120:36, 214:107'),
  kirk: r('AUD:155'),
  carothers: r('166:54'),
  morrill: r('213:39, 215:47, 323:44'),
  'pastore-hall': r('122:40, 124:198, 201:54, 208:42, 219:30, 234:64, 259:30, 305:42, 350:49'),
  avedisian: r('105:30, 170:161, 240:48'),
  quinn: r('AUD:168, 103:56, 104:52, 209:40, 211:48, 214:32, 219:24, 314:48'),
  'ranger-hall': r('202:32, 208:28, 301:30, 302:32, 306:28, 307:28, 310:28, 312:32, 403:32, 404:28, 408:20'),
  'rodman-hall': r('109:45'),
  'swan-hall': r(
    '201:30, 202:30, 203:48, 204:36, 205:36, 206:48, 207:36, 209:24, 211:24, 213:24, 215:36, 305:48, 306:48, 309:42, 311:48, 313:36, AUD:231',
  ),
  tyler: r('106:30, 108:32'),
  washburn: r('111:45, 112:45, 132:35, 133:35, 208:36, 219:45, 220:45, 308:35, 309:36, 316:48'),
  'white-hall': r('113:154, 202:73, 204:62, 205:120, 206:60, 220:20'),
  'woodward-hall': r('216:55, 318:55, 341:24'),
};
