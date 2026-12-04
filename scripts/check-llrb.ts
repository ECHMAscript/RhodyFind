// Checks the left-leaning red-black tree against a plain sorted array: tens of
// thousands of random inserts, deletes and deleteMins, with every invariant
// verified along the way. Run: npx tsx scripts/check-llrb.ts
import { LLRBTree } from '../src/lib/llrb';

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};
let seed = 12345;
const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;

const tree = new LLRBTree<number, string>((a, b) => a - b);
const ref = new Map<number, string>();
const sorted = () => [...ref.keys()].sort((a, b) => a - b);

let broken: string | null = null;
let mismatch = 0;
let worstHeightRatio = 0;
for (let i = 0; i < 40000 && !broken; i++) {
  const op = rnd(10);
  const k = rnd(2000);
  if (op < 5) {
    tree.set(k, `v${k}`);
    ref.set(k, `v${k}`);
  } else if (op < 8) {
    const had = ref.delete(k);
    if (tree.delete(k) !== had) mismatch++;
  } else {
    const s = sorted();
    const got = tree.deleteMin();
    if ((got?.key ?? null) !== (s[0] ?? null)) mismatch++;
    if (s.length) ref.delete(s[0]);
  }
  if (i % 97 === 0) {
    broken = tree.check();
    if (tree.size !== ref.size) mismatch++;
    if (tree.size > 1) worstHeightRatio = Math.max(worstHeightRatio, tree.height() / Math.log2(tree.size + 1));
  }
}
check(!broken, `invariants hold through 40,000 random operations${broken ? ` (${broken})` : ''}`);
check(mismatch === 0, `matches a sorted-array reference (${mismatch} mismatches)`);
check(worstHeightRatio <= 2, `height stays within 2·log2(n) (worst ${worstHeightRatio.toFixed(2)}·log2 n)`);

// Order queries against the reference.
const s = sorted();
let orderBad = 0;
for (let i = 0; i < 2000; i++) {
  const q = rnd(2100) - 50;
  const ceil = s.find((x) => x >= q);
  const flo = [...s].reverse().find((x) => x <= q);
  if (tree.ceiling(q)?.key !== ceil) orderBad++;
  if (tree.floor(q)?.key !== flo) orderBad++;
  if (tree.rank(q) !== s.filter((x) => x < q).length) orderBad++;
  const lo = rnd(2000);
  const hi = lo + rnd(300);
  const want = s.filter((x) => x >= lo && x <= hi);
  const got = tree.range(lo, hi).map((e) => e.key);
  if (want.join() !== got.join()) orderBad++;
  if (
    tree
      .range(lo, hi, 3)
      .map((e) => e.key)
      .join() !== want.slice(0, 3).join()
  )
    orderBad++;
}
check(orderBad === 0, `ceiling, floor, rank and range agree with the reference (${orderBad} wrong)`);
check(tree.min()?.key === s[0] && tree.max()?.key === s[s.length - 1], 'min and max');

// Sorted inserts are the worst case for a plain binary search tree (it becomes a list).
const seq = new LLRBTree<number, number>((a, b) => a - b);
for (let i = 0; i < 100000; i++) seq.set(i, i);
check(
  seq.check() === null && seq.height() <= 2 * Math.log2(100001),
  `100,000 keys inserted in order: height ${seq.height()} (a plain BST would be 100,000)`,
);
while (seq.size > 50000) seq.deleteMin();
check(seq.check() === null && seq.min()?.key === 50000, 'deleteMin down to half keeps it balanced');

process.exit(failures ? 1 : 0);
