# Design: model-steps

## Layers
```
handle() in src/gateway.ts
  -> limitAdaption(inner, quota, ip)      one quota unit per request, null when refused (R5, R6)
     -> createAdaption({apiKey, fetch})   chat() + checks (R2, R3, R4)
        -> POST <hosted model API>/chat/completions
```
- `src/adaption.ts` holds the client, the checks, the quota and `limitAdaption`. Every function takes `fetch` and the clock as parameters, so tests run with no network.
- A check is a pure function. The client returns the model text only when the check accepts it, so the gateway never has to validate a model output a second time.
- `limitAdaption` wraps the four steps in one gate. The first call decides `used` or `capped`; later calls reuse the decision.

## Decisions
- **Code checks, not trust.** Digit runs, byte length, the callsign and the parser are cheap to check and are the facts an operator acts on.
- **Null on every failure.** The gateway has one fallback, the model-free reply, so a timeout, a bad status and a failed check all look the same to it.
- **Per-request quota unit.** A request may call a step several times (squeeze passes, claim check). Counting requests keeps the caps in operator terms.
- **In-memory counters.** No store to run. The cost is that each Vercel instance counts alone; R7 states that the account budget is the real limit.
- **Own-property alias lookup.** `SQUEEZE_ALIASES` is read with `Object.hasOwn`, so an env value such as `toString` stays a plain model name.

## Correctness properties
The properties 15 to 21 of `qsolink-templates` (translate, squeeze and suggest checks, LANG round trip, failed call, one signed line, flagged claim) cover R2 and R6. The properties below, numbered MS-1 to MS-7 so they do not collide with Properties 22 to 31 of `qsolink-templates`, cover R3 to R5.

### Property MS-1: Quota windows
For any caps and any sequence of takes over time, the admitted takes never exceed `perIp` per IP or `global` per hour in any window, and never exceed `daily` in any 24 hours.
**Validates: R5.4, R5.7**. Test: `test/model-steps.test.ts` "MS-1".

### Property MS-2: A refusal stays a refusal
After an IP spends its cap, any number of further takes inside the window are refused.
**Validates: R5.4**. Test: `test/model-steps.test.ts` "MS-2".

### Property MS-3: One unit per request
For any sequence of steps in one request, the quota is asked once, the report is `used` or `capped`, and a refused request makes no model call.
**Validates: R5.1, R5.2, R5.3, R6.2**. Test: `test/model-steps.test.ts` "MS-3".

### Property MS-4: Squeeze pass limit
For any text, limit and model output, including failures, `squeeze` makes at most three model calls.
**Validates: R3.1**. Test: `test/model-steps.test.ts` "MS-4".

### Property MS-5: The number check
`keepsNumbers` is reflexive, accepts any text that contains the source, and rejects an output that lacks a digit run of the source.
**Validates: R2.2, R2.3**. Test: `test/model-steps.test.ts` "MS-5".

### Property MS-6: Cap parsing
For any string in a cap variable, a non-negative integer is used exactly and anything else gives the default.
**Validates: R5.5, R5.6**. Test: `test/model-steps.test.ts` "MS-6".

### Property MS-7: Squeeze model choice
For any value of `QSOLINK_SQUEEZE_MODEL`, the result is non-empty and is the default, the alias target or the trimmed value.
**Validates: R4.2, R4.3, R4.4**. Test: `test/model-steps.test.ts` "MS-7".

## What changed
- **Squeeze moved models and gained a number list and three passes.** On `deepseek-v4-flash` the squeeze fit at most 2 of 9 live replies. On `glm-5.3-flash`, with the digit runs listed in the prompt and up to three passes (R3), a live run fit 12 of 12.
- **A property test found a bug in model choice.** The first run of MS-7 failed on the input `toString`: the alias table was a plain object, so `QSOLINK_SQUEEZE_MODEL=toString` returned `Object.prototype.toString` instead of a model name. The lookup now uses `Object.hasOwn`, and R4.4 names the case.
