import { readFileSync, writeFileSync, readdirSync, chmodSync } from 'node:fs';

// Locate the single test case: /input/<id>.in -> /output/<id>.out.
// argv fallback exists only so the same file can be exercised locally.
let inPath, outPath;
let caseId = null;
try {
  const names = readdirSync('/input');
  for (let i = 0; i < names.length; i++) {
    if (names[i].endsWith('.in')) { caseId = names[i].slice(0, -3); break; }
  }
  if (caseId === null && names.length === 1) {
    const dot = names[0].lastIndexOf('.');
    caseId = dot > 0 ? names[0].slice(0, dot) : names[0];
  }
} catch { /* fall through to argv paths below */ }
if (caseId !== null) {
  inPath = '/input/' + caseId + '.in';
  outPath = '/output/' + caseId + '.out';
} else {
  inPath = process.argv[2];
  outPath = process.argv[3];
}

const buf = readFileSync(inPath);
const n = buf.length;

// Open-addressing hash table over word spans in `buf`.
// Slots hold entry index + 1 (0 = empty). Entries keep the first
// occurrence's offset/length, a cached hash, and the count.
// Words of up to 9 letters also carry a packed key: the letters as
// base-32 digits (a=1..z=26) behind a leading 1 sentinel, which is
// unique per word including its length. A table hit for such a word
// is confirmed by one numeric compare instead of a byte loop; longer
// words fall back to comparing the actual bytes. Either way a hash
// collision alone never merges two different words.
let cap = 1 << 16;
let mask = cap - 1;
let growAt = (cap * 7 / 10) | 0;
let slots = new Int32Array(cap);
let eStart = new Int32Array(cap);
let eLen = new Int32Array(cap);
let eHash = new Uint32Array(cap);
let eCount = new Uint32Array(cap);
let ePack = new Float64Array(cap);
let distinct = 0;

function grow() {
  const oldSlots = slots, oldStart = eStart, oldLen = eLen,
        oldHash = eHash, oldCount = eCount, oldPack = ePack;
  cap <<= 1;
  mask = cap - 1;
  growAt = (cap * 7 / 10) | 0;
  slots = new Int32Array(cap);
  eStart = new Int32Array(cap);
  eLen = new Int32Array(cap);
  eHash = new Uint32Array(cap);
  eCount = new Uint32Array(cap);
  ePack = new Float64Array(cap);
  let d = 0;
  for (let i = 0; i < oldSlots.length; i++) {
    const v = oldSlots[i];
    if (v === 0) continue;
    const e = v - 1;
    let s = oldHash[e] & mask;
    while (slots[s] !== 0) s = (s + 1) & mask;
    slots[s] = d + 1;
    eStart[d] = oldStart[e];
    eLen[d] = oldLen[e];
    eHash[d] = oldHash[e];
    eCount[d] = oldCount[e];
    ePack[d] = oldPack[e];
    d++;
  }
  distinct = d;
}

// Byte-wise lexicographic compare of two spans; shorter prefix first.
function spanCmp(aStart, aLen, bStart, bLen) {
  const m = aLen < bLen ? aLen : bLen;
  for (let i = 0; i < m; i++) {
    const d = buf[aStart + i] - buf[bStart + i];
    if (d !== 0) return d;
  }
  return aLen - bLen;
}

let i = 0;
while (i < n) {
  const c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let h = 2166136261;
  let p = 1;
  let len = 0;
  while (i < n) {
    const b = buf[i];
    if (b < 97 || b > 122) break;
    h = Math.imul(h ^ b, 16777619);
    if (len < 9) p = p * 32 + (b - 96);
    len++;
    i++;
  }
  h = (h ^ len) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h >>>= 0;

  let s = h & mask;
  for (;;) {
    const v = slots[s];
    if (v === 0) {
      slots[s] = distinct + 1;
      eStart[distinct] = start;
      eLen[distinct] = len;
      eHash[distinct] = h;
      eCount[distinct] = 1;
      ePack[distinct] = len <= 9 ? p : 0;
      distinct++;
      if (distinct >= growAt) grow();
      break;
    }
    const e = v - 1;
    if (eHash[e] === h && eLen[e] === len) {
      if (len <= 9) {
        if (ePack[e] === p) { eCount[e]++; break; }
      } else {
        const es = eStart[e];
        let eq = true;
        for (let k = 0; k < len; k++) {
          if (buf[es + k] !== buf[start + k]) { eq = false; break; }
        }
        if (eq) { eCount[e]++; break; }
      }
    }
    s = (s + 1) & mask;
  }
}

// Partial selection: keep the best 10 entries sorted by count desc,
// then word asc (byte order). A candidate tying the 10th count still
// displaces it when its word sorts earlier.
const top = [];
for (let e = 0; e < distinct; e++) {
  const cnt = eCount[e];
  if (top.length === 10) {
    const last = top[9];
    if (cnt < eCount[last]) continue;
    if (cnt === eCount[last] &&
        spanCmp(eStart[e], eLen[e], eStart[last], eLen[last]) > 0) continue;
  }
  let pos = top.length;
  while (pos > 0) {
    const o = top[pos - 1];
    if (eCount[o] > cnt) break;
    if (eCount[o] === cnt &&
        spanCmp(eStart[o], eLen[o], eStart[e], eLen[e]) < 0) break;
    pos--;
  }
  top.splice(pos, 0, e);
  if (top.length > 10) top.length = 10;
}

let out = '';
for (let k = 0; k < top.length; k++) {
  const e = top[k];
  out += buf.toString('latin1', eStart[e], eStart[e] + eLen[e]) + ' ' + eCount[e] + '\n';
}
writeFileSync(outPath, out);
chmodSync(outPath, 0o644);
