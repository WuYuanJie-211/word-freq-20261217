# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/WuYuanJie-211/word-freq-20261217/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/WuYuanJie-211/word-freq-20261217/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty: read the lowercase ASCII text in
`/input/<id>.in` and write the ten most frequent words to
`/output/<id>.out`, one `<word> <count>` per line, ordered by count
descending then word ascending.

## Approach

The input is read once as a `Buffer` and scanned byte by byte — a word
is a maximal run of bytes in `a`–`z`, so no regular expression and no
per-token string is ever built. Word spans are counted in a custom
open-addressing hash table keyed by a mixed 32-bit hash of the span
bytes. Words of up to nine letters are also packed into a single
number (base-32 digits behind a sentinel), so a repeat is confirmed
by one numeric compare; longer words are confirmed by comparing the
actual bytes. Either way a hash collision alone never merges two
different words, so words engineered to collide under common 32-bit
hashes still count separately. Entries store only the first
occurrence's offset and length, the cached hash, the packed key, and
a `Uint32` count. In local benchmarks this counting loop runs about
3x faster than confirming every hit with a byte loop, and about 2x
faster end-to-end than counting with a `Map` of decoded strings.

The top ten are picked by partial selection: a ten-slot list kept
sorted by (count desc, word asc), where a candidate tying the tenth
count displaces it when its word sorts earlier in byte order. Only the
winning words are decoded to strings, once, for output.

Run with Node 22 as `node main.ts` (`main.ts` imports `main.mjs`).
Standard library only.
