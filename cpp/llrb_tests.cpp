// Correctness tests for the left-leaning red-black tree, against std::map.
// Build and run: make -C cpp test-llrb
#include <cmath>
#include <cstdio>
#include <iterator>
#include <map>
#include <random>
#include <vector>

#include "board.hpp"
#include "llrb.hpp"

using namespace rhody;

static int failures = 0;

#define CHECK(cond, ...)                                 \
  do {                                                   \
    if (!(cond)) {                                       \
      std::printf("FAIL %s:%d: ", __FILE__, __LINE__);   \
      std::printf(__VA_ARGS__);                          \
      std::printf("\n");                                 \
      ++failures;                                        \
    } else {                                             \
      std::printf("PASS  ");                             \
      std::printf(__VA_ARGS__);                          \
      std::printf("\n");                                 \
    }                                                    \
  } while (0)

int main() {
  std::mt19937 rng(12345);
  auto rnd = [&](int n) { return int(rng() % unsigned(n)); };

  // Random inserts, deletes and deleteMins against std::map, every invariant checked.
  LLRBTree<int, int> tree;
  std::map<int, int> ref;
  int broken = 0, mismatch = 0;
  double worstRatio = 0;
  for (int i = 0; i < 200000 && !broken; ++i) {
    const int op = rnd(10), k = rnd(5000);
    if (op < 5) {
      tree.put(k, k * 2);
      ref[k] = k * 2;
    } else if (op < 8) {
      if (tree.erase(k) != (ref.erase(k) == 1)) ++mismatch;
    } else {
      int got = -1;
      const bool had = tree.min(&got);
      if (had != !ref.empty() || (had && got != ref.begin()->first)) ++mismatch;
      tree.eraseMin();
      if (!ref.empty()) ref.erase(ref.begin());
    }
    if (i % 101 == 0) {
      broken = tree.check();
      if (tree.size() != ref.size()) ++mismatch;
      if (tree.size() > 1) worstRatio = std::max(worstRatio, tree.height() / std::log2(double(tree.size()) + 1));
    }
  }
  CHECK(!broken, "invariants hold through 200,000 random operations (code %d)", broken);
  CHECK(mismatch == 0, "matches std::map (%d mismatches)", mismatch);
  CHECK(worstRatio <= 2.0, "height stays within 2*log2(n) (worst %.2f*log2 n)", worstRatio);

  // Order queries against std::map.
  int orderBad = 0;
  for (int i = 0; i < 5000; ++i) {
    const int q = rnd(5200) - 100;
    int got = 0;
    auto it = ref.lower_bound(q);
    const bool hasCeil = tree.ceiling(q, &got);
    if (hasCeil != (it != ref.end()) || (hasCeil && got != it->first)) ++orderBad;
    auto up = ref.upper_bound(q);
    const bool hasFloor = tree.floor(q, &got);
    const bool refFloor = up != ref.begin();
    if (hasFloor != refFloor || (hasFloor && got != std::prev(up)->first)) ++orderBad;
    if (tree.rank(q) != std::size_t(std::distance(ref.begin(), ref.lower_bound(q)))) ++orderBad;
    const int lo = rnd(5000), hi = lo + rnd(400);
    std::vector<int> want, have;
    for (auto r = ref.lower_bound(lo); r != ref.end() && r->first <= hi && want.size() < 7; ++r) want.push_back(r->first);
    tree.range(lo, hi, 7, [&](const int& key, const int&) { have.push_back(key); });
    if (want != have) ++orderBad;
  }
  CHECK(orderBad == 0, "ceiling, floor, rank and range agree with std::map (%d wrong)", orderBad);

  // In-order inserts: the worst case for a plain binary search tree.
  LLRBTree<int, int> seq;
  for (int i = 0; i < 1000000; ++i) seq.put(i, i);
  CHECK(seq.check() == 0 && seq.height() <= 2 * std::log2(1000001.0), "1,000,000 keys inserted in order: height %d (a plain BST would be 1,000,000)",
        seq.height());
  while (seq.size() > 500000) seq.eraseMin();
  int first = -1;
  seq.min(&first);
  CHECK(seq.check() == 0 && first == 500000, "eraseMin down to half keeps it balanced");

  // The departures board's keys: (place, time, bus), one place's departures in time order.
  Board board;
  for (int i = 0; i < 300; ++i) board.insert(i % 40, 1000.0 + rnd(3600), i);
  int ordered = 1;
  for (int place = 0; place < 40; ++place) {
    double last = -1;
    int n = 0;
    board.range(place, 0, 1e9, 100, [&](const BoardKey& k) {
      if (k.place != place || k.at < last) ordered = 0;
      last = k.at;
      ++n;
    });
    if (n != (place < 300 % 40 ? 300 / 40 + 1 : 300 / 40)) ordered = 0;
  }
  CHECK(ordered && board.tree.check() == 0, "board: each place's departures come back in time order");

  std::printf("%s\n", failures ? "SOME TESTS FAILED" : "all tests passed");
  return failures ? 1 : 0;
}
