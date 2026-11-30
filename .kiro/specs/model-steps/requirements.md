# Requirements: model-steps

The gateway can call hosted models for four optional steps: translate a reply (LANG), squeeze a long reply to fit the byte budget, suggest a template line for free text, and check an HFAsk rewrite for claims the source does not state. The steps are off by default. A model output reaches the operator only after a code check passes. When a step fails or is refused, the reply is the one the gateway sends without model steps. The first spec, `qsolink-templates`, defines the steps at the reply level (R6 to R10); this spec covers how the steps are limited, selected and kept safe.

## Glossary
- **Step**: one of `translate`, `squeeze`, `suggest`, `flaggedClaims` on the `Adaption` interface in `src/adaption.ts`.
- **Check**: a pure function that accepts or rejects a model output (`checkTranslation`, `checkSqueeze`, `checkSuggestion`).
- **Digit run**: a maximal run of ASCII digits in a text.
- **Quota**: the in-memory counter made by `createQuota`, with a per-IP cap, a global cap per hour and a daily cap.
- **Request**: one operator line handled by the gateway.

## R1 Switch
1. THE gateway SHALL make no model call unless `ADAPTION_API_KEY` is non-empty and `QSOLINK_ADAPTION` equals `1`.
2. WHEN the key is empty, THE gateway SHALL treat the steps as off even if `QSOLINK_ADAPTION` equals `1`.

## R2 Output checks
1. WHEN a step returns text, THE client SHALL pass it on only if its check accepts it; otherwise THE client SHALL return null.
2. THE translate check SHALL require a non-empty output within the byte limit, the callsign once at the end, every digit run of the source, every `SRC:` tag of the source, and no business wording.
3. THE squeeze check SHALL require a non-empty output within the byte limit, every digit run of the source, and no business wording.
4. THE suggest check SHALL require a line the parser accepts, within the byte limit, with no digit run the operator did not write, and an address or callsign the operator wrote.
5. WHEN a model call fails (network error, timeout, non-2xx status, bad shape, or `finish_reason` of `length`), THE client SHALL return null.

## R3 Squeeze passes
1. WHEN a squeeze is requested, THE client SHALL make at most three model calls, with limits of 70%, 50% and 40% of the byte limit.
2. WHEN a pass returns text that keeps every digit run but fails the check, THE next pass SHALL start from that text; otherwise it SHALL start from the source.
3. THE squeeze prompt SHALL list the digit runs of the source that must stay.

## R4 Model choice
1. THE gateway SHALL use `MODELS.translate`, `MODELS.squeeze`, `MODELS.suggest` and `MODELS.claims` as named in `src/adaption.ts`.
2. WHEN `QSOLINK_SQUEEZE_MODEL` is empty or only spaces, THE gateway SHALL use `MODELS.squeeze`.
3. WHEN `QSOLINK_SQUEEZE_MODEL` equals `gemma`, THE gateway SHALL use `gemma-4-31b-it`.
4. WHEN `QSOLINK_SQUEEZE_MODEL` is any other text, THE gateway SHALL use its trimmed value, including values that match names on `Object.prototype`.

## R5 Caps
1. WHEN a request makes its first model call, THE gateway SHALL take one unit from the quota for that IP.
2. THE gateway SHALL take no further unit for later model calls of the same request.
3. IF the quota refuses the unit, THEN every step of that request SHALL return null and no model call SHALL be made.
4. THE quota SHALL admit at most `perIp` units per IP and at most `global` units in total inside any one-hour window, and at most `daily` units inside any 24-hour window.
5. THE caps SHALL come from `QSOLINK_ADAPTION_PER_IP_HOUR` (default 3), `QSOLINK_ADAPTION_GLOBAL_HOUR` (default 30) and `QSOLINK_ADAPTION_DAILY` (default 100).
6. IF a cap variable is not a non-negative integer, THEN THE gateway SHALL use the default for that cap.
7. WHEN a cap is 0, THE quota SHALL refuse every request.
8. WHEN a request never reaches a model step, THE gateway SHALL take no unit and report no state.

## R6 Fallback and report
1. WHEN a step returns null, THE gateway SHALL send exactly the reply it sends without model steps.
2. THE response SHALL report `used` when the quota admitted the request, `capped` when it refused, and nothing when no model step was reached.
3. THE gateway SHALL NOT send ghost lines or refusals to a model.

## R7 Counters across instances
1. WHERE the gateway runs as several instances, each instance SHALL keep its own counters, and the account budget with the model provider SHALL be the hard limit on spend.
