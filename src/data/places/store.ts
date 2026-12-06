// Place details, loaded when needed (the "hybrid" plan):
//
//  - The basics (name, kind, location) are always in the app (data/locations.ts),
//    so a place's page can draw its header and map the moment it opens.
//  - The rest (history, facts, galleries) is in a file per place, loaded on
//    demand through DETAIL_LOADERS, and fetched a beat early when someone shows
//    intent (picks the place on the map or in search, or points at "Learn more").
//
// The cache holds each place's *pending* load, not just the result, so the
// early fetch and the page share one download: id -> Promise, O(1).
import { useEffect, useState } from 'react';
import { RESTROOMS } from '../locations';
import { DETAIL_LOADERS } from './loaders';
import type { PlaceDetails } from './types';

const pending = new Map<string, Promise<PlaceDetails | undefined>>();
const loaded = new Map<string, PlaceDetails | undefined>();

// URI's list of gender-inclusive restrooms (2021, archived copy; the page has
// since been taken down), added to the bathrooms of the buildings it names.
const RESTROOM_LIST = {
  label: 'URI Gender & Sexuality Center: gender-inclusive restrooms (2021, archived)',
  url: 'https://web.archive.org/web/20260908195923/https://web.uri.edu/gender-sexuality/restrooms/',
};

function withRestrooms(id: string, d: PlaceDetails): PlaceDetails {
  const where = RESTROOMS[id];
  if (!where) return d;
  const listed = `Gender-inclusive: ${where} (URI list, 2021)`;
  return { ...d, bathrooms: d.bathrooms ? `${d.bathrooms}. ${listed}` : listed, sources: [...d.sources, RESTROOM_LIST] };
}

/** Whether a place has a details file at all (the page shows the basics either way). */
export const hasDetails = (id: string) => id in DETAIL_LOADERS;

/** A place's details: loaded once, then from the cache. Resolves undefined for a place with none. */
export function loadDetails(id: string): Promise<PlaceDetails | undefined> {
  let p = pending.get(id);
  if (!p) {
    const load = DETAIL_LOADERS[id];
    p = (load ? load().then((m) => withRestrooms(id, m.default)) : Promise.resolve(undefined)).then(
      (d) => {
        loaded.set(id, d);
        return d;
      },
      (err) => {
        // A failed download (offline) can be tried again next time.
        pending.delete(id);
        throw err;
      },
    );
    pending.set(id, p);
  }
  return p;
}

/** Start loading a place's details in the background (on hover, on selecting it on the map). */
export function prefetchDetails(id: string | undefined) {
  if (id) loadDetails(id).catch(() => {});
}

/** The details if they've already arrived (no waiting). */
export const peekDetails = (id: string): PlaceDetails | undefined => loaded.get(id);

/** Every place's details (Emily reads them all). */
export const loadAllDetails = () => Promise.all(Object.keys(DETAIL_LOADERS).map(loadDetails));

/**
 * A place's details for a screen: what's cached right away, then the rest when
 * it arrives. `loading` is true while a details file is on its way.
 */
export function usePlaceDetails(id: string | undefined): { details?: PlaceDetails; loading: boolean; failed: boolean } {
  const [state, setState] = useState<{ id?: string; details?: PlaceDetails; failed: boolean }>(() => ({
    id,
    details: id ? peekDetails(id) : undefined,
    failed: false,
  }));
  useEffect(() => {
    if (!id || !hasDetails(id) || loaded.has(id)) return;
    let live = true;
    loadDetails(id).then(
      (details) => live && setState({ id, details, failed: false }),
      () => live && setState({ id, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  // A different place than the state was made for: what's cached for it.
  const current = state.id === id ? state : { details: id ? peekDetails(id) : undefined, failed: false };
  const details = current.details ?? (id ? peekDetails(id) : undefined);
  return { details, loading: !!id && hasDetails(id) && !details && !current.failed, failed: current.failed };
}
