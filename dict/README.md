# Published compression dictionary

Part 97 allows any technique whose technical characteristics are publicly documented (47 CFR 97.309(a)(4)). Encoding that obscures meaning is banned (97.113(a)(4)). `dictionary.json` is the published definition of every abbreviation QSOLink uses on air. Changing it requires a commit.

## Format

`dictionary.json` is a flat JSON object. Each key is an uppercase token (letters and digits, no spaces). Each value is the plain English phrase it stands for.

```json
{ "EVAC": "evacuation", "RDCLSD": "road closed" }
```

## Rules

- Plain substitution only. Nothing is encrypted or keyed.
- Compress: replace each known phrase, longest phrase first, case-insensitive on word boundaries, output in uppercase.
- Expand: replace each token with its phrase. Anyone can reverse a message with this file and `src/compress.ts`.
- A token never equals a word inside any phrase, so expansion is unambiguous. `test/compress.test.ts` checks this.

## How entries are added

`scripts/grow-dict.mjs` asks a model to propose entries from the proof requests, the proof replies and `data/traffic.jsonl` when it exists. The model only proposes. `src/dict-grow.ts` decides, and keeps an entry only if all of these hold:

- The token is letters and digits, and is shorter in bytes than the phrase.
- The token and the phrase are not already in the dictionary.
- The token is not a word in any phrase, not a word in the corpus, and not in the system English word list.
- The phrase has at most 4 words, occurs at least 3 times in the corpus, and contains no existing token.
- Adding the entry lowers the corpus byte count.

Each kept entry is a plain phrase-to-token line in `dictionary.json`, committed like any other change. The 18 entries added on 2026-11-29 came from `deepseek-v4-flash` on the Adaption Labs API and cut the proof corpus from 39,840 to 34,784 bytes. See `docs/dict-growth.md` for the entries and the rejected proposals.
