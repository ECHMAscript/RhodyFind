// Types for the Emscripten module built from cpp/board_api.cpp (see src/lib/departures.ts).
export type BoardModule = {
  _malloc(bytes: number): number;
  _free(ptr: number): void;
  _board_create(): number;
  _board_free(handle: number): void;
  _board_insert(handle: number, place: number, at: number, id: number): void;
  _board_erase(handle: number, place: number, at: number, id: number): number;
  /** A place's departures from..to, soonest first: ids into outIds, times into outAt. Returns how many. */
  _board_range(handle: number, place: number, from: number, to: number, limit: number, outIds: number, outAt: number): number;
  _board_next(handle: number, place: number, from: number, outId: number, outAt: number): number;
  _board_size(handle: number): number;
  _board_height(handle: number): number;
  /** 0 if every red-black invariant holds. */
  _board_check(handle: number): number;
  HEAPF64: Float64Array;
  HEAP32: Int32Array;
};

declare const createBoardModule: ((options?: object) => Promise<BoardModule>) | null;
export default createBoardModule;
