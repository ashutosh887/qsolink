# Gemma squeeze adapter

Status (30 Nov 2026): the run finished. Status `succeeded`, 2 of 2 iterations, platform-reported best win rate 0.6684, `download_available` true. The adapter was downloaded to `data/` (git-ignored). It is not served and not measured, so no adapter is in use and nothing in the gateway calls one. Serving needs a GPU host, and that is pending a quota.

The idea is a LoRA on `google/gemma-4-31B-it`, trained through the provider's AutoScientist, that turns long source text into a reply that fits the byte budget, keeps every number and ends with the callsign. It would replace the prompted `squeeze` step.

## What the model provider's API offers

Probed on 29 Nov 2026 against the provider's API (base URL in `src/adaption.ts`) with the project key (never printed), and checked against the provider's documentation.

| Request | HTTP status |
|---|---|
| GET /models | 200, nine chat models including `gemma-4-31b-it` and `gemma-4-26b-a4b-it` |
| GET /autoscientist | 200, `{"runs":[]}` before this work |
| GET /autoscientist/models | 200, includes `google/gemma-4-31B-it` (SFT and DPO, lora and full, reasoning training supported) |
| GET /datasets | 200 |
| GET /fine-tuning/jobs, /files, /adapters, /jobs, /runs, /deployments, /usage, /me | 404 |
| GET /docs, /openapi.json | 404 |
| POST /datasets (raw mode, jsonl) | 200, returns a presigned upload URL |
| PUT presigned URL | 200 |
| POST /datasets/{id}/upload/complete | 200 |
| POST /autoscientist/recommend-hyperparams | 200: lora_r 8, alpha 8, 1 epoch, lr 1e-4, modules q_proj,v_proj |
| POST /autoscientist | first try 400 (a `column_mapping` naming `prompt` and `completion` is checked against the processed schema, so it was dropped), second try 202 |

Documented limits for Gemma 4 31B: at least 10,000 effective rows, `lora_r` up to 64. The run uses the platform's `lora_r` of 8.

Output is a downloadable checkpoint (`GET /autoscientist/{id}/download`, a tar archive with `adapter_model.safetensors`). The docs describe no hosted inference for a trained checkpoint, and the chat endpoint lists only base models. So a finished adapter would have to be served elsewhere before the gateway could call it. This is unconfirmed until a run finishes.

## Dataset

`scripts/gemma-dataset.mjs` writes `data/gemma-squeeze.jsonl` (git-ignored) and `data/gemma-dataset-report.json`.

- Prompt: the same instruction the squeeze step sends (byte limit, numbers that must stay, callsign), then the source text.
- Sources, generated from a seeded generator (`rng` from `src/transport.ts`): NOAA-style forecasts (30%), encyclopedia-style answers for HFAsk (40%), long shelter and relay messages (30%). Limits come from `BUDGETS` in `src/budget.ts`: 256, 1024 and 4096 bytes.
- Completion: the source passed through `compress()` (the published dictionary), then filler words, standard abbreviations, punctuation and prepositions are removed one step at a time, and digitless sentences are dropped last. The first step that fits wins. The callsign is appended last.
- Every row is checked with `checkSqueeze` and `checkTranslation` from `src/adaption.ts` (within budget, every digit run kept, callsign last, not business traffic). Rows that cannot be made to fit are rejected, not kept.

Result of the run: 10,500 rows written from 105,966 candidates. Rejected: 32,607 already fit the limit (nothing to squeeze), 62,859 could not be made to fit without losing a number, 0 failed a check, 0 duplicates. Source mix: 3,150 forecasts, 4,200 encyclopedia, 3,150 messages. Completions are 34.7% of prompt bytes.

Limits of the data: the completions are dictionary-token telegraph text such as `HINER 101`, so a model trained on them learns the published dictionary, not free paraphrase. Sources are templated, so the held-out comparison below is also templated text.

`test/gemma-dataset.test.ts` checks 300 in-process rows against the same functions, determinism and uniqueness, and that `checkRow` rejects a dropped number or a missing callsign.

## Training job

`scripts/gemma-train.mjs upload | recommend | run | status | download` (key read from the environment).

- Dataset id `b8b05884-759e-4cd3-8594-d44c7eeefc12`, 10,500 rows, status `succeeded`.
- Run id `77fc5196-b7e1-4f2f-a2d5-2728ec3eff4e`, model `google/gemma-4-31B-it`, instruction (SFT), `max_iterations` 2, target win rate 0.8 (platform default).
- State at 29 Nov 2026: `running`, 1 of 2 iterations complete, `best_win_rate` 0.6684, `download_available` false.
- State on 30 Nov 2026: `succeeded`, 2 of 2 iterations, `best_win_rate` 0.6684, `download_available` true, no error. The win rate is the platform's own figure. How it is computed is not documented here, so it is not a QSOLink measurement.

## The downloaded adapter

Downloaded on 30 Nov 2026 to `data/gemma-adapter/` (git-ignored): `adapter_model.safetensors` (43,856,576 bytes) with its config. `adapter_config.json` records base model `google/gemma-4-31B-it`, `r` 8, `lora_alpha` 8 and target modules `q_proj` and `v_proj`. The archive is 46,134,567 bytes.

Not done: serving, and any measurement with `scripts/gemma-compare.mjs`. The provider's chat endpoint lists only base models, so serving needs a GPU host that can load the 31B base plus the adapter. That is waiting on a GPU quota. The host will be torn down after measuring.

## Squeeze model option

`QSOLINK_SQUEEZE_MODEL` selects the squeeze model (`src/adaption.ts`, `squeezeModelFrom`). Unset keeps `glm-5.3-flash`. `gemma` maps to the provider's hosted base `gemma-4-31b-it`. Any other value is passed as a model id. This is the base model, not the adapter.

## Live comparison (base Gemma, not the adapter)

`scripts/gemma-compare.mjs`: 12 held-out texts (seed 7, 256-byte mode), one squeeze call each, pass means the step's own checks passed.

| Model | Passed | Mean time |
|---|---|---|
| glm-5.3-flash | 2 of 12 | 1.6 s |
| gemma-4-31b-it (base) | 1 of 12 | 7.1 s |

These texts carry 8 to 15 numbers each in 250 bytes, so they are harder than the proof requests. Neither prompted model is good at them. Whether the adapter does better is unknown until it finishes and is served.

## README

Do not list the adapter in the README as working. Only the dataset script, the training script and the model option run today.

## Before any claim

The run has finished and the checkpoint is downloaded. Serving it needs, in order: a host that can load `google/gemma-4-31B-it` plus the LoRA (about 31B parameters, so a large GPU or a runtime that supports adapters, for example vLLM), an OpenAI-compatible endpoint in front of it, and a `QSOLINK_SQUEEZE_MODEL` value plus base URL that point at that endpoint. Then `scripts/gemma-compare.mjs` must run against it and the pass count be recorded here. Until then the README, the site and the llms files say that no adapter is in use.
