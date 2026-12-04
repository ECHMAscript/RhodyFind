// C interface to the departures board's red-black tree, compiled to
// WebAssembly (make -C cpp wasm) and called from src/lib/departures.ts.
//
// Memory: JS allocates the output arrays with malloc/free in the module's heap
// and passes pointers; results are written into them.
#include <emscripten/emscripten.h>

#include <memory>
#include <vector>

#include "board.hpp"

using namespace rhody;

namespace {

std::vector<std::unique_ptr<Board>> boards;  // handle = position in this list

Board* get(int h) { return h >= 0 && h < int(boards.size()) ? boards[h].get() : nullptr; }

}  // namespace

extern "C" {

EMSCRIPTEN_KEEPALIVE int board_create() {
  boards.push_back(std::make_unique<Board>());
  return int(boards.size()) - 1;
}

EMSCRIPTEN_KEEPALIVE void board_free(int h) {
  if (get(h)) boards[h].reset();
}

/** Adds a departure. O(log n). */
EMSCRIPTEN_KEEPALIVE void board_insert(int h, int place, double at, int id) {
  if (Board* b = get(h)) b->insert(place, at, id);
}

/** Removes a departure; 1 if it was there. O(log n). */
EMSCRIPTEN_KEEPALIVE int board_erase(int h, int place, double at, int id) {
  Board* b = get(h);
  return b && b->erase(place, at, id) ? 1 : 0;
}

/**
 * A place's departures from `from` to `to`, soonest first, at most `limit`:
 * ids into outIds, times into outAt. Returns how many. O(log n + k).
 */
EMSCRIPTEN_KEEPALIVE int board_range(int h, int place, double from, double to, int limit, int* outIds, double* outAt) {
  Board* b = get(h);
  if (!b || limit <= 0) return 0;
  int n = 0;
  b->range(place, from, to, std::size_t(limit), [&](const BoardKey& k) {
    outIds[n] = k.id;
    outAt[n] = k.at;
    ++n;
  });
  return n;
}

/** The first departure at a place at or after `from`; 1 if there is one. O(log n). */
EMSCRIPTEN_KEEPALIVE int board_next(int h, int place, double from, int* outId, double* outAt) {
  Board* b = get(h);
  BoardKey k{};
  if (!b || !b->next(place, from, &k)) return 0;
  *outId = k.id;
  *outAt = k.at;
  return 1;
}

EMSCRIPTEN_KEEPALIVE int board_size(int h) {
  Board* b = get(h);
  return b ? int(b->tree.size()) : 0;
}

EMSCRIPTEN_KEEPALIVE int board_height(int h) {
  Board* b = get(h);
  return b ? b->tree.height() : 0;
}

/** 0 if every red-black invariant holds (for tests). */
EMSCRIPTEN_KEEPALIVE int board_check(int h) {
  Board* b = get(h);
  return b ? b->tree.check() : -1;
}

}  // extern "C"
