// RhodyFind ordered map: a left-leaning red-black tree (Sedgewick, 2008).
// Header-only so the same code builds natively (tests) and to WebAssembly
// (the shuttle departures board, src/lib/departures.ts).
//
// The tree mirrors a 2-3 tree. Every node carries the color of the link from
// its parent; a red link glues a node to its parent into one 3-node. Rules:
//   1. red links lean left;
//   2. no node touches two red links;
//   3. every root-to-null path crosses the same number of black links.
// So the height is at most 2*log2(n) and every operation is O(log n) in the
// worst case. Three local fixes restore the rules after a change: rotate left
// (a red right link), rotate right (two reds in a row), flip colors (split a
// temporary 4-node). Delete keeps a red link on the way down (moveRedLeft /
// moveRedRight) so the node it removes is never a lone black node.
//
// Nodes live in one array (indices, not pointers) with a free list, so an
// insert after the first few doesn't allocate, and nodes sit close in memory.
// Each node also stores its subtree size, for O(log n) size and rank.
#pragma once

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <vector>

namespace rhody {

template <class Key, class Value, class Less = std::less<Key>>
class LLRBTree {
 public:
  explicit LLRBTree(Less less = Less()) : less_(less) {}

  std::size_t size() const { return sizeOf(root_); }
  bool empty() const { return root_ == NIL; }

  // ---- lookup ----

  /** Pointer to the value for key, or nullptr. O(log n). */
  const Value* get(const Key& key) const {
    int x = root_;
    while (x != NIL) {
      const int c = cmp(key, nodes_[x].key);
      if (c < 0) x = nodes_[x].left;
      else if (c > 0) x = nodes_[x].right;
      else return &nodes_[x].value;
    }
    return nullptr;
  }
  bool contains(const Key& key) const { return get(key) != nullptr; }

  // ---- insert ----

  /** Adds the key, or replaces its value. O(log n). */
  void put(const Key& key, const Value& value) {
    root_ = put(root_, key, value);
    nodes_[root_].red = false;
  }

  // ---- delete ----

  /** Removes the key if present; returns whether it was. O(log n). */
  bool erase(const Key& key) {
    if (!contains(key)) return false;
    if (!isRed(left(root_)) && !isRed(right(root_))) nodes_[root_].red = true;
    root_ = remove(root_, key);
    if (root_ != NIL) nodes_[root_].red = false;
    return true;
  }

  /** Removes the smallest key. O(log n). */
  bool eraseMin() {
    if (root_ == NIL) return false;
    if (!isRed(left(root_)) && !isRed(right(root_))) nodes_[root_].red = true;
    root_ = removeMin(root_);
    if (root_ != NIL) nodes_[root_].red = false;
    return true;
  }

  // ---- order queries ----

  /** The smallest entry, or false if empty. O(log n). */
  bool min(Key* key, Value* value = nullptr) const {
    if (root_ == NIL) return false;
    const int m = minNode(root_);
    if (key) *key = nodes_[m].key;
    if (value) *value = nodes_[m].value;
    return true;
  }

  /** The smallest entry with key >= q. O(log n). */
  bool ceiling(const Key& q, Key* key, Value* value = nullptr) const {
    int x = root_, best = NIL;
    while (x != NIL) {
      const int c = cmp(q, nodes_[x].key);
      if (c == 0) {
        best = x;
        break;
      }
      if (c < 0) {
        best = x;
        x = nodes_[x].left;
      } else {
        x = nodes_[x].right;
      }
    }
    if (best == NIL) return false;
    if (key) *key = nodes_[best].key;
    if (value) *value = nodes_[best].value;
    return true;
  }

  /** The largest entry with key <= q. O(log n). */
  bool floor(const Key& q, Key* key, Value* value = nullptr) const {
    int x = root_, best = NIL;
    while (x != NIL) {
      const int c = cmp(q, nodes_[x].key);
      if (c == 0) {
        best = x;
        break;
      }
      if (c > 0) {
        best = x;
        x = nodes_[x].right;
      } else {
        x = nodes_[x].left;
      }
    }
    if (best == NIL) return false;
    if (key) *key = nodes_[best].key;
    if (value) *value = nodes_[best].value;
    return true;
  }

  /** How many keys are smaller than q. O(log n). */
  std::size_t rank(const Key& q) const {
    int x = root_;
    std::size_t r = 0;
    while (x != NIL) {
      const int c = cmp(q, nodes_[x].key);
      if (c < 0) {
        x = nodes_[x].left;
      } else if (c > 0) {
        r += 1 + sizeOf(nodes_[x].left);
        x = nodes_[x].right;
      } else {
        return r + sizeOf(nodes_[x].left);
      }
    }
    return r;
  }

  /**
   * Calls visit(key, value) for lo <= key <= hi in order, stopping after
   * limit entries. O(log n + k): only subtrees that can hold keys in range
   * are entered.
   */
  template <class Visit>
  std::size_t range(const Key& lo, const Key& hi, std::size_t limit, Visit visit) const {
    std::size_t count = 0;
    rangeFrom(root_, lo, hi, limit, count, visit);
    return count;
  }

  // ---- checks (tests) ----

  /** Longest root-to-null path, for checking the 2*log2(n) bound. */
  int height() const { return heightOf(root_); }

  /** 0 if every invariant holds, else which one broke (see the codes below). */
  int check() const {
    if (isRed(root_)) return 1;  // root is red
    int blackHeight = -1;
    const Key* prev = nullptr;
    return checkNode(root_, 0, blackHeight, prev);
  }

  enum : int { kRootRed = 1, kOrder = 2, kSize = 3, kRedRight = 4, kTwoReds = 5, kBlackHeight = 6 };

 private:
  static constexpr int NIL = -1;

  struct Node {
    Key key;
    Value value;
    int left;
    int right;
    std::uint32_t size;
    bool red;
  };

  std::vector<Node> nodes_;
  std::vector<int> free_;  // recycled node slots
  int root_ = NIL;
  Less less_;

  int cmp(const Key& a, const Key& b) const { return less_(a, b) ? -1 : less_(b, a) ? 1 : 0; }
  bool isRed(int h) const { return h != NIL && nodes_[h].red; }
  std::size_t sizeOf(int h) const { return h == NIL ? 0 : nodes_[h].size; }
  int left(int h) const { return h == NIL ? NIL : nodes_[h].left; }
  int right(int h) const { return h == NIL ? NIL : nodes_[h].right; }
  void update(int h) { nodes_[h].size = std::uint32_t(1 + sizeOf(nodes_[h].left) + sizeOf(nodes_[h].right)); }

  int alloc(const Key& key, const Value& value) {
    const Node n{key, value, NIL, NIL, 1, true};
    if (!free_.empty()) {
      const int i = free_.back();
      free_.pop_back();
      nodes_[i] = n;
      return i;
    }
    nodes_.push_back(n);
    return int(nodes_.size()) - 1;
  }
  void release(int h) { free_.push_back(h); }

  /** A right-leaning red link becomes left-leaning. */
  int rotateLeft(int h) {
    const int x = nodes_[h].right;
    nodes_[h].right = nodes_[x].left;
    nodes_[x].left = h;
    nodes_[x].red = nodes_[h].red;
    nodes_[h].red = true;
    nodes_[x].size = nodes_[h].size;
    update(h);
    return x;
  }

  /** A left-leaning red link becomes right-leaning (to fix two reds in a row). */
  int rotateRight(int h) {
    const int x = nodes_[h].left;
    nodes_[h].left = nodes_[x].right;
    nodes_[x].right = h;
    nodes_[x].red = nodes_[h].red;
    nodes_[h].red = true;
    nodes_[x].size = nodes_[h].size;
    update(h);
    return x;
  }

  /** Splits a temporary 4-node (or, going down in delete, joins one). */
  void flipColors(int h) {
    nodes_[h].red = !nodes_[h].red;
    nodes_[nodes_[h].left].red = !nodes_[nodes_[h].left].red;
    nodes_[nodes_[h].right].red = !nodes_[nodes_[h].right].red;
  }

  /** Restores the three rules on the way back up. */
  int balance(int h) {
    if (isRed(nodes_[h].right) && !isRed(nodes_[h].left)) h = rotateLeft(h);
    if (isRed(nodes_[h].left) && isRed(left(nodes_[h].left))) h = rotateRight(h);
    if (isRed(nodes_[h].left) && isRed(nodes_[h].right)) flipColors(h);
    update(h);
    return h;
  }

  /** Makes h.left or one of its children red, so delete can go left. */
  int moveRedLeft(int h) {
    flipColors(h);
    if (isRed(left(nodes_[h].right))) {
      nodes_[h].right = rotateRight(nodes_[h].right);
      h = rotateLeft(h);
      flipColors(h);
    }
    return h;
  }

  /** Makes h.right or one of its children red, so delete can go right. */
  int moveRedRight(int h) {
    flipColors(h);
    if (isRed(left(nodes_[h].left))) {
      h = rotateRight(h);
      flipColors(h);
    }
    return h;
  }

  int put(int h, const Key& key, const Value& value) {
    if (h == NIL) return alloc(key, value);
    const int c = cmp(key, nodes_[h].key);
    if (c < 0) {
      const int l = put(nodes_[h].left, key, value);
      nodes_[h].left = l;
    } else if (c > 0) {
      const int r = put(nodes_[h].right, key, value);
      nodes_[h].right = r;
    } else {
      nodes_[h].value = value;
    }
    // (Children are assigned through a local: put() may grow nodes_ and move it.)
    return balance(h);
  }

  int minNode(int h) const {
    while (nodes_[h].left != NIL) h = nodes_[h].left;
    return h;
  }

  int removeMin(int h) {
    if (nodes_[h].left == NIL) {
      release(h);
      return NIL;
    }
    if (!isRed(nodes_[h].left) && !isRed(left(nodes_[h].left))) h = moveRedLeft(h);
    const int l = removeMin(nodes_[h].left);
    nodes_[h].left = l;
    return balance(h);
  }

  int remove(int h, const Key& key) {
    if (cmp(key, nodes_[h].key) < 0) {
      if (!isRed(nodes_[h].left) && !isRed(left(nodes_[h].left))) h = moveRedLeft(h);
      const int l = remove(nodes_[h].left, key);
      nodes_[h].left = l;
    } else {
      if (isRed(nodes_[h].left)) h = rotateRight(h);
      if (cmp(key, nodes_[h].key) == 0 && nodes_[h].right == NIL) {
        release(h);
        return NIL;
      }
      if (!isRed(nodes_[h].right) && !isRed(left(nodes_[h].right))) h = moveRedRight(h);
      if (cmp(key, nodes_[h].key) == 0) {
        // Replace with the successor, then delete the successor from the right.
        const int s = minNode(nodes_[h].right);
        nodes_[h].key = nodes_[s].key;
        nodes_[h].value = nodes_[s].value;
        const int r = removeMin(nodes_[h].right);
        nodes_[h].right = r;
      } else {
        const int r = remove(nodes_[h].right, key);
        nodes_[h].right = r;
      }
    }
    return balance(h);
  }

  template <class Visit>
  void rangeFrom(int x, const Key& lo, const Key& hi, std::size_t limit, std::size_t& count, Visit& visit) const {
    if (x == NIL || count >= limit) return;
    const int cLo = cmp(lo, nodes_[x].key);
    const int cHi = cmp(hi, nodes_[x].key);
    if (cLo < 0) rangeFrom(nodes_[x].left, lo, hi, limit, count, visit);
    if (count >= limit) return;
    if (cLo <= 0 && cHi >= 0) {
      visit(nodes_[x].key, nodes_[x].value);
      ++count;
    }
    if (cHi > 0) rangeFrom(nodes_[x].right, lo, hi, limit, count, visit);
  }

  int heightOf(int h) const { return h == NIL ? 0 : 1 + std::max(heightOf(nodes_[h].left), heightOf(nodes_[h].right)); }

  int checkNode(int x, int blacks, int& blackHeight, const Key*& prev) const {
    if (x == NIL) {
      if (blackHeight < 0) blackHeight = blacks;
      return blackHeight == blacks ? 0 : kBlackHeight;
    }
    const Node& n = nodes_[x];
    if (n.size != 1 + sizeOf(n.left) + sizeOf(n.right)) return kSize;
    if (isRed(n.right)) return kRedRight;
    if (n.red && isRed(n.left)) return kTwoReds;
    const int nb = blacks + (n.red ? 0 : 1);
    if (const int e = checkNode(n.left, nb, blackHeight, prev)) return e;
    if (prev && !less_(*prev, n.key)) return kOrder;  // in order, strictly increasing
    prev = &n.key;
    return checkNode(n.right, nb, blackHeight, prev);
  }
};

}  // namespace rhody
