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
