# Dictionary growth run, 2026-11-29

Published dictionary change under 47 CFR 97.309(a)(4). The entries below are in `dict/dictionary.json`.

## Method

- Command: `node --env-file=.env --experimental-strip-types scripts/grow-dict.mjs` (add `--apply` to write the file).
- Model: `deepseek-v4-flash` on the model provider's API (`/chat/completions`), asked for at most 25 entries. The API key stays in `.env`.
- Corpus: 302 strings. These are the 200 proof request lines, the raw WX and POS reply text from `baselineAgent` in `proof/run.mjs`, and the HFAsk stub answer for each HFAsk request. `data/traffic.jsonl` does not exist yet, so no live traffic was used.
- Filter: `src/dict-grow.ts`. Rules are listed in `dict/README.md`.

## Result

| Measure | Before | After |
|---|---|---|
| Corpus bytes, 302 strings (script) | 39,840 | 34,784 |
| Valid proof lines only, 170 lines, real `compress()` | 37,038 | 32,006 |

The script saved 5,056 bytes (12.7%). On the 170 valid lines, `compress()` from `src/compress.ts` saved 5,032 bytes (13.6%). The first figure was measured before the entries were written, the second after, through the shipped `compress()`.

The proof numbers in `proof/results.json` did not change. A before and after run of `runProof()` on 29 Nov 2026 gave the same resolved share (98.8%) and the same bytes on air per request (288.1 in that run). The current `proof/results.json` holds 98.8% and 288.8. Only HFAsk replies pass through the dictionary at run time, and those replies are already cut to the byte budget. The stub text in the proof set is also the main source of these entries, so the saving shows the filter works and does not predict savings on real traffic.

## Kept (18)

| Token | Phrase |
|---|---|
| CHCPCP | chance of precipitation |
| RNFLAMT | rainfall amounts |
| GSTHIA | gusts as high as |
| WND | wind |
| EMGMGT | emergency management |
| EOCNCTL | ares eoc net control |
| SMPLX | simplex |
| DGPEATR | digipeater |
| BATRDO | battery radio |
| CTYEM | county emergency management |
| HISCHL | high school |
| LWNER | low near |
| HINER | high near |
| WNDYRAIN | windy with rain |
| LTSNW | light snow |
| LFTMORN | left home this morning |
| PRTSUN | partly sunny |
| EVACD | evacuated |

## Rejected (7)

All seven were rejected because the phrase is longer than 4 words, so it would memorise a sentence instead of abbreviating a phrase.

| Token | Phrase |
|---|---|
| QRTRIN | quarter and half of an inch possible |
| FLWINST | follow instructions from local emergency management |
| MVEHIGR | move to higher ground if water is rising |
| NOFLWDRV | do not drive through flood water |
| BOILTRT | boil or treat water before drinking |
| CHKNEI | check on neighbours who may need help |
| SHLTRLST | shelters are listed by county emergency management and the red cross |

An earlier run, before the 4-word and 3-occurrence rules, kept all 25 proposals and reported 12,503 bytes saved. Those entries included whole sentences from the stub text, so the rules were added and the run was repeated. That earlier result was not applied.

## Checks

`npm test` on 29 Nov 2026, at the time of this run: 165 tests passed, including `test/dict-grow.test.ts` and the existing dictionary tests (token shorter than phrase, no token equal to a phrase word, P8 idempotence and no lengthening, P9 round trip).
