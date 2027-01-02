// "Ask me first": what the page shows of a change. The comparing is tried out on thousands of small
// lists, against the slow way that is sure to be right. Run: node tests/change.mjs
import { steps, blocks } from '../web/change.js';

let bad = 0, n = 0;
const same = (what, got, want) => { n++; const [a, b] = [got, want].map((x) => JSON.stringify(x)); if (a !== b) { bad++; if (bad < 20) console.log(`${what}\n  gives ${a}\n  not   ${b}`); } };

// The most that two lists can have in common.
function common(a, b) {
  const t = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) t[i][j] = a[i - 1] === b[j - 1] ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);
  return t[a.length][b.length];
}
let seed = 7;
const upTo = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
for (let i = 0; i < 20000; i++) {
  const [a, b] = [0, 0].map(() => Array.from({ length: upTo(10) }, () => 'abcd'[upTo(4)])), all = steps(a, b), of = (...signs) => all.filter(([s]) => signs.includes(s)).map(([, v]) => v).join('');
  same(`${a.join('')} to ${b.join('')}`, [of('=', '-'), of('=', '+'), of('=').length], [a.join(''), b.join(''), common(a, b)]);
}

// Long files: few changes are found quickly, and two that differ everywhere do not hold up the page.
const long = Array.from({ length: 20000 }, (_, i) => `line ${i}`), few = long.map((l, i) => (i % 500 ? l : `${l}!`)), none = long.map((l) => `${l}?`);
const began = performance.now();
same('forty changes', steps(long, few).filter(([s]) => s === '+').length, 40);
same('all of it', [steps(long, none).filter(([s]) => s === '-').length, steps(long, none).filter(([s]) => s === '+').length], [20000, 20000]);
same('in time', performance.now() - began < 5000, true);

same('one price', blocks('Rye 6.50\nBun 3.10', 'Rye 6.90\nBun 3.10'), [{ was: ['Rye 6.50'], now: ['Rye 6.90'] }, { same: ['Bun 3.10'] }]);
same('a new line', blocks('a\nb', 'a\nx\nb'), [{ same: ['a'] }, { was: [], now: ['x'] }, { same: ['b'] }]);
same('a line less', blocks('a\nx\nb', 'a\nb'), [{ same: ['a'] }, { was: ['x'], now: [] }, { same: ['b'] }]);
same('only an empty line', blocks('a\nb', 'a\n\nb').filter((b) => !b.same), []);
same('nothing', blocks('a', 'a'), [{ same: ['a'] }]);
console.log(bad ? `${bad} of ${n} wrong` : `${n} comparisons right`);
process.exit(bad ? 1 : 0);
