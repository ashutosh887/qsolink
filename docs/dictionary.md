# Dictionary

Back to the [README](../README.md).

`dict/dictionary.json` is the published compression table: 99 entries, each a token and the plain English phrase it stands for. `src/compress.ts` replaces known phrases, longest first, and outputs uppercase. Anyone can reverse a message with the file.

- Plain substitution only. Nothing is encrypted or keyed.
- Every token is shorter than its phrase, and no token equals a word inside any phrase, so expansion is unambiguous (Properties 8 and 9).
- The dictionary never changes without a commit that also updates `dict/README.md`. A development hook runs the compression tests when either file is saved.

`npm run grow:dict` asks a hosted model for new entries at build time. The model only proposes. Code keeps an entry only if its token is shorter than its phrase, collides with no token or word in the corpus, the phrase has at most 4 words and occurs at least 3 times, and the entry saves bytes. The 18 entries kept on 29 Nov 2026 save 13.6% of the bytes on the proof set's 170 valid lines. Seven proposals were rejected for being longer than 4 words. See [docs/dict-growth.md](dict-growth.md) and [dict/README.md](../dict/README.md).
