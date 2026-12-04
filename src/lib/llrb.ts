/**
 * A left-leaning red-black tree (Sedgewick, 2008): an ordered map that stays
 * balanced by mirroring a 2-3 tree.
 *
 * Every node has a color for the link from its parent. A red link glues a node
 * to its parent into one 2-3 "3-node"; the tree keeps three rules:
 *   1. red links lean left,
 *   2. no node has two red links touching it,
 *   3. every path from the root to a null link crosses the same number of
 *      black links (perfect black balance).
 * So the height is at most 2·log2(n), and every operation below is O(log n)
 * in the worst case, not just on average.
 *
 * Only three local fixes restore the rules after a change: rotate left (a red
 * right link), rotate right (two reds in a row) and flip colors (a temporary
 * 4-node splits). Delete keeps a red link on the way down (moveRedLeft /
 * moveRedRight) so the node it removes is never a lone black node.
 *
 * Each node also stores the size of its subtree, for O(log n) size and rank.
 */

const RED = true;
const BLACK = false;

type Node<K, V> = {
  key: K;
  value: V;
  left: Node<K, V> | null;
  right: Node<K, V> | null;
  color: boolean;
  size: number;
};

export type Compare<K> = (a: K, b: K) => number;

export class LLRBTree<K, V> {
  private root: Node<K, V> | null = null;

  constructor(private readonly cmp: Compare<K>) {}

  // ---- node helpers ----

  private static isRed<K, V>(n: Node<K, V> | null): boolean {
    return !!n && n.color === RED;
  }

  private static sizeOf<K, V>(n: Node<K, V> | null): number {
    return n ? n.size : 0;
  }

  private static update<K, V>(h: Node<K, V>) {
    h.size = 1 + LLRBTree.sizeOf(h.left) + LLRBTree.sizeOf(h.right);
  }

  /** A right-leaning red link becomes left-leaning. */
  private static rotateLeft<K, V>(h: Node<K, V>): Node<K, V> {
    const x = h.right!;
    h.right = x.left;
    x.left = h;
    x.color = h.color;
    h.color = RED;
    x.size = h.size;
    LLRBTree.update(h);
    return x;
  }

  /** A left-leaning red link becomes right-leaning (to fix two reds in a row). */
  private static rotateRight<K, V>(h: Node<K, V>): Node<K, V> {
    const x = h.left!;
    h.left = x.right;
    x.right = h;
    x.color = h.color;
    h.color = RED;
    x.size = h.size;
    LLRBTree.update(h);
    return x;
  }

  /** Splits a temporary 4-node (or, on the way down in delete, joins one). */
  private static flipColors<K, V>(h: Node<K, V>) {
    h.color = !h.color;
    h.left!.color = !h.left!.color;
    h.right!.color = !h.right!.color;
  }

  /** Restores the three rules on the way back up. */
  private static balance<K, V>(h: Node<K, V>): Node<K, V> {
    if (LLRBTree.isRed(h.right) && !LLRBTree.isRed(h.left)) h = LLRBTree.rotateLeft(h);
    if (LLRBTree.isRed(h.left) && LLRBTree.isRed(h.left!.left)) h = LLRBTree.rotateRight(h);
    if (LLRBTree.isRed(h.left) && LLRBTree.isRed(h.right)) LLRBTree.flipColors(h);
    LLRBTree.update(h);
    return h;
  }

  /** Makes h.left or one of its children red, so delete can go left. */
  private static moveRedLeft<K, V>(h: Node<K, V>): Node<K, V> {
    LLRBTree.flipColors(h);
    if (LLRBTree.isRed(h.right!.left)) {
      h.right = LLRBTree.rotateRight(h.right!);
      h = LLRBTree.rotateLeft(h);
      LLRBTree.flipColors(h);
    }
    return h;
  }

  /** Makes h.right or one of its children red, so delete can go right. */
  private static moveRedRight<K, V>(h: Node<K, V>): Node<K, V> {
    LLRBTree.flipColors(h);
    if (LLRBTree.isRed(h.left!.left)) {
      h = LLRBTree.rotateRight(h);
      LLRBTree.flipColors(h);
    }
    return h;
  }

  // ---- size and lookup ----

  get size(): number {
    return LLRBTree.sizeOf(this.root);
  }

  isEmpty(): boolean {
    return this.root === null;
  }

  /** O(log n). */
  get(key: K): V | undefined {
    let x = this.root;
    while (x) {
      const c = this.cmp(key, x.key);
      if (c < 0) x = x.left;
      else if (c > 0) x = x.right;
      else return x.value;
    }
    return undefined;
  }

  has(key: K): boolean {
    return this.get(key) !== undefined;
  }

  // ---- insert ----

  /** Adds the key, or replaces its value. O(log n). */
  set(key: K, value: V): void {
    this.root = this.put(this.root, key, value);
    this.root.color = BLACK;
  }

  private put(h: Node<K, V> | null, key: K, value: V): Node<K, V> {
    if (!h) return { key, value, left: null, right: null, color: RED, size: 1 };
    const c = this.cmp(key, h.key);
    if (c < 0) h.left = this.put(h.left, key, value);
    else if (c > 0) h.right = this.put(h.right, key, value);
    else h.value = value;
    // The three fixes, bottom-up.
    if (LLRBTree.isRed(h.right) && !LLRBTree.isRed(h.left)) h = LLRBTree.rotateLeft(h);
    if (LLRBTree.isRed(h.left) && LLRBTree.isRed(h.left!.left)) h = LLRBTree.rotateRight(h);
    if (LLRBTree.isRed(h.left) && LLRBTree.isRed(h.right)) LLRBTree.flipColors(h);
    LLRBTree.update(h);
    return h;
  }

  // ---- delete ----

  /** Removes and returns the smallest entry. O(log n). */
  deleteMin(): { key: K; value: V } | undefined {
    if (!this.root) return undefined;
    const min = this.minNode(this.root);
    const out = { key: min.key, value: min.value };
    if (!LLRBTree.isRed(this.root.left) && !LLRBTree.isRed(this.root.right)) this.root.color = RED;
    this.root = LLRBTree.removeMin(this.root);
    if (this.root) this.root.color = BLACK;
    return out;
  }

  private static removeMin<K, V>(h: Node<K, V>): Node<K, V> | null {
    if (!h.left) return null;
    if (!LLRBTree.isRed(h.left) && !LLRBTree.isRed(h.left.left)) h = LLRBTree.moveRedLeft(h);
    h.left = LLRBTree.removeMin(h.left!);
    return LLRBTree.balance(h);
  }

  /** Removes the key if present; returns whether it was. O(log n). */
  delete(key: K): boolean {
    if (!this.root || !this.has(key)) return false;
    if (!LLRBTree.isRed(this.root.left) && !LLRBTree.isRed(this.root.right)) this.root.color = RED;
    this.root = this.remove(this.root, key);
    if (this.root) this.root.color = BLACK;
    return true;
  }

  private remove(h: Node<K, V>, key: K): Node<K, V> | null {
    if (this.cmp(key, h.key) < 0) {
      if (!LLRBTree.isRed(h.left) && !LLRBTree.isRed(h.left!.left)) h = LLRBTree.moveRedLeft(h);
      h.left = this.remove(h.left!, key);
    } else {
      if (LLRBTree.isRed(h.left)) h = LLRBTree.rotateRight(h);
      if (this.cmp(key, h.key) === 0 && !h.right) return null;
      if (!LLRBTree.isRed(h.right) && !LLRBTree.isRed(h.right!.left)) h = LLRBTree.moveRedRight(h);
      if (this.cmp(key, h.key) === 0) {
        // Replace with the successor, then delete the successor from the right.
        const succ = this.minNode(h.right!);
        h.key = succ.key;
        h.value = succ.value;
        h.right = LLRBTree.removeMin(h.right!);
      } else {
        h.right = this.remove(h.right!, key);
      }
    }
    return LLRBTree.balance(h);
  }

  // ---- order queries ----

  private minNode(h: Node<K, V>): Node<K, V> {
    while (h.left) h = h.left;
    return h;
  }

  /** The smallest entry. O(log n). */
  min(): { key: K; value: V } | undefined {
    if (!this.root) return undefined;
    const n = this.minNode(this.root);
    return { key: n.key, value: n.value };
  }

  /** The largest entry. O(log n). */
  max(): { key: K; value: V } | undefined {
    let h = this.root;
    if (!h) return undefined;
    while (h.right) h = h.right;
    return { key: h.key, value: h.value };
  }

  /** The smallest entry with key >= `key`. O(log n). */
  ceiling(key: K): { key: K; value: V } | undefined {
    let x = this.root;
    let best: Node<K, V> | null = null;
    while (x) {
      const c = this.cmp(key, x.key);
      if (c === 0) return { key: x.key, value: x.value };
      if (c < 0) {
        best = x;
        x = x.left;
      } else x = x.right;
    }
    return best ? { key: best.key, value: best.value } : undefined;
  }

  /** The largest entry with key <= `key`. O(log n). */
  floor(key: K): { key: K; value: V } | undefined {
    let x = this.root;
    let best: Node<K, V> | null = null;
    while (x) {
      const c = this.cmp(key, x.key);
      if (c === 0) return { key: x.key, value: x.value };
      if (c > 0) {
        best = x;
        x = x.right;
      } else x = x.left;
    }
    return best ? { key: best.key, value: best.value } : undefined;
  }

  /** How many keys are smaller than `key`. O(log n). */
  rank(key: K): number {
    let x = this.root;
    let r = 0;
    while (x) {
      const c = this.cmp(key, x.key);
      if (c < 0) x = x.left;
      else if (c > 0) {
        r += 1 + LLRBTree.sizeOf(x.left);
        x = x.right;
      } else return r + LLRBTree.sizeOf(x.left);
    }
    return r;
  }

  /**
   * Entries with lo <= key <= hi, in order, stopping after `limit`.
   * O(log n + k) for k entries returned: only subtrees that can hold keys in
   * range are entered.
   */
  range(lo: K, hi: K, limit = Infinity): { key: K; value: V }[] {
    const out: { key: K; value: V }[] = [];
    const walk = (x: Node<K, V> | null) => {
      if (!x || out.length >= limit) return;
      const cLo = this.cmp(lo, x.key);
      const cHi = this.cmp(hi, x.key);
      if (cLo < 0) walk(x.left);
      if (out.length >= limit) return;
      if (cLo <= 0 && cHi >= 0) out.push({ key: x.key, value: x.value });
      if (cHi > 0) walk(x.right);
    };
    walk(this.root);
    return out;
  }

  /** Every entry in key order. O(n). */
  entries(): { key: K; value: V }[] {
    const out: { key: K; value: V }[] = [];
    const walk = (x: Node<K, V> | null) => {
      if (!x) return;
      walk(x.left);
      out.push({ key: x.key, value: x.value });
      walk(x.right);
    };
    walk(this.root);
    return out;
  }

  // ---- checks (for tests) ----

  /** Height of the tree (longest root-to-leaf path), for checking the 2·log2(n) bound. */
  height(): number {
    const h = (x: Node<K, V> | null): number => (x ? 1 + Math.max(h(x.left), h(x.right)) : 0);
    return h(this.root);
  }

  /** Checks every invariant; returns the first one broken, or null. */
  check(): string | null {
    const root = this.root;
    if (LLRBTree.isRed(root)) return 'root is red';
    // In order.
    const keys = this.entries().map((e) => e.key);
    for (let i = 1; i < keys.length; i++) if (this.cmp(keys[i - 1], keys[i]) >= 0) return 'keys out of order';
    // Sizes, left-leaning reds, no two reds in a row, perfect black balance.
    let blackHeight = -1;
    const visit = (x: Node<K, V> | null, blacks: number): string | null => {
      if (!x) {
        if (blackHeight < 0) blackHeight = blacks;
        return blackHeight === blacks ? null : 'black heights differ';
      }
      if (x.size !== 1 + LLRBTree.sizeOf(x.left) + LLRBTree.sizeOf(x.right)) return 'subtree size wrong';
      if (LLRBTree.isRed(x.right)) return 'red link leans right';
      if (LLRBTree.isRed(x) && LLRBTree.isRed(x.left)) return 'two red links in a row';
      return visit(x.left, blacks + (x.color === BLACK ? 1 : 0)) ?? visit(x.right, blacks + (x.color === BLACK ? 1 : 0));
    };
    return visit(root, 0);
  }
}
