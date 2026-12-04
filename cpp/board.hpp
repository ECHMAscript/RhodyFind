// The shuttle departures board's index: every predicted arrival, keyed by
// (place, arrival time, departure id), in a left-leaning red-black tree.
// Keys sort by place first, so one place's departures sit side by side in time
// order: a stop's board is one range query, O(log n + k).
//
// Places and departure ids are small integers; the app maps its own string
// ids to them (src/lib/departures.ts). Times are milliseconds.
#pragma once

#include "llrb.hpp"

namespace rhody {

struct BoardKey {
  int place;
  double at;
  int id;
};

struct BoardKeyLess {
  bool operator()(const BoardKey& a, const BoardKey& b) const {
    if (a.place != b.place) return a.place < b.place;
    if (a.at != b.at) return a.at < b.at;
    return a.id < b.id;
  }
};

struct Empty {};

struct Board {
  LLRBTree<BoardKey, Empty, BoardKeyLess> tree;

  void insert(int place, double at, int id) { tree.put(BoardKey{place, at, id}, Empty{}); }
  bool erase(int place, double at, int id) { return tree.erase(BoardKey{place, at, id}); }

  /** A place's departures between two times, soonest first, up to limit. O(log n + k). */
  template <class Visit>
  std::size_t range(int place, double from, double to, std::size_t limit, Visit visit) const {
    // Ids are non-negative, so -1 and INT_MAX bracket every departure at a time.
    return tree.range(BoardKey{place, from, -1}, BoardKey{place, to, 0x7fffffff}, limit,
                      [&](const BoardKey& k, const Empty&) { visit(k); });
  }

  /** The first departure at a place at or after a time. O(log n). */
  bool next(int place, double from, BoardKey* out) const {
    BoardKey k{};
    if (!tree.ceiling(BoardKey{place, from, -1}, &k) || k.place != place) return false;
    *out = k;
    return true;
  }
};

}  // namespace rhody
