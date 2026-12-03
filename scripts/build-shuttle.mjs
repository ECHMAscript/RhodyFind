// Snapshots URI's shuttle routes and stops from the public TransLoc (Ride
// Systems) feed behind uri.transloc.com into src/data/shuttleRoutes.json.
// The Shuttle page draws this at once, then refreshes it live.
//
//   npm run build:shuttle

import { writeFileSync } from 'node:fs';

const FEED = 'https://uri.transloc.com/Services/JSONPRelay.svc';
const OUT = new URL('../src/data/shuttleRoutes.json', import.meta.url);

const res = await fetch(`${FEED}/GetRoutesForMapWithScheduleWithEncodedLine?apiKey=&isDispatch=false`, {
  headers: { 'User-Agent': 'RhodyFind (student project)' },
});
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const routes = await res.json();

const out = {
  fetched: new Date().toISOString(),
  routes: routes
    .filter((r) => r.IsVisibleOnMap)
    .sort((a, b) => a.Order - b.Order)
    .map((r) => ({
      id: r.RouteID,
      name: r.Description.trim(),
      color: r.MapLineColor,
      line: r.EncodedPolyline,
      stops: (r.Stops || [])
        .sort((a, b) => a.Order - b.Order)
        .map((s) => ({
          id: s.RouteStopID,
          stopId: s.AddressID,
          name: (s.Description || s.Line1 || '').trim(),
          lat: s.Latitude,
          lng: s.Longitude,
        })),
    })),
};

writeFileSync(OUT, `${JSON.stringify(out)}\n`);
console.log(out.routes.map((r) => `${r.name}: ${r.stops.length} stops`).join('; '));
