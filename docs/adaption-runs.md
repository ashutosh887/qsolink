# Hosted model runs

Recorded 29 Nov 2026 against the model provider's API (base URL in `src/adaption.ts`) through `src/adaption.ts`, called from `handle()` in `src/gateway.ts`. The source reply for LANG was supplied by a fixed agent so NOAA was not a variable. Model ids were checked once with `GET /models`: `nemotron-SEA-LION-v4.8-120b-a12b`, `deepseek-v4-flash` and `glm-5.3-flash` are listed.

Every request carried `max_tokens: 6000` and `reasoning_effort: "low"`. The field is accepted by all three models. On `deepseek-v4-flash` it cut one probe from a 6000-token run that ended with `finish_reason: length` to 252 tokens in 2.7 s. `chat_template_kwargs` and `thinking` are rejected with HTTP 400 (`invalid_request`). Times below are one attempt each, without the waits for rate-limit retries.

| Step | Model | Time | Completion tokens | Result |
|---|---|---|---|---|
| LANG:TL | `nemotron-SEA-LION-v4.8-120b-a12b` | 8.7 s | 1,223 | kept, 119 bytes |
| LANG:ID | `nemotron-SEA-LION-v4.8-120b-a12b` | 6.9 s | 1,101 | kept, 114 bytes |
| Squeeze (29 Nov, first run) | `deepseek-v4-flash` | 4.5 s | 411 | kept, 245 bytes (source 409 bytes) |
| Free text to a line | `glm-5.3-flash` | 1.8 s | 25 | kept, parses, 122 bytes |
| Claim check, faithful rewrite | `deepseek-v4-flash` | 2.5 s | 156 | `[]` |
| Claim check, rewrite with an invented claim | `deepseek-v4-flash` | 4.5 s | 459 | one claim flagged |

## LANG:TL and LANG:ID

Input `WX:97035 LANG:TL`, English reply from the stub agent (89 bytes):

```
WX 97035 TONIGHT CLOUDY 44F WIND 5MPH NE. TOMORROW SUNNY 49F WIND 3MPH. NO ALERTS. N0CALL
```

Reply sent for `LANG:TL` (119 bytes):

```
WX 97035 GABI MAULAN 44F HANGIN 5MPH HILAGANG-SILANGAN. BUKAS MAINIT NA ARAW 49F HANGIN 3MPH. WALANG MGA BABALA. N0CALL
```

Reply sent for `WX:97035 LANG:ID` (114 bytes):

```
Cuaca 97035 MALAM INI BERAWAN 44F ANGIN 5MPH UTARA TIMUR. BESOK CERAH 49F ANGIN 3MPH. TIDAK ADA PERINGATAN. N0CALL
```

The code check passed: within 256 bytes, ends with `N0CALL` once, and 97035, 44, 5, 49, 3 and 0 present as digit runs.

## Squeeze

Input `HFAsk:TYPHOON LEYTE`, with an agent answer of 409 bytes. Today's reply is cut at 256 bytes and ends `Roads to…TX CUT N0CALL`.

Source:

```
Typhoon warning for Leyte. Storm surge of 3 m expected by 06:00 along the east coast. Evacuate to the Palo school shelter now, use Route 1 inland, and bring water for 3 days. Do not use the coast road, the Tanauan bridge is closed. Roads to Tacloban may flood. Shelters at Palo, Tanauan and Dulag are open. Boats will not sail until the warning ends. Keep a battery radio on and listen for updates every hour.
```

Reply sent with the squeeze step (245 bytes, no cut):

```
Typhoon Leyte. Surge 3m 06:00 east coast. Evacuate Palo school shelter via Route 1, bring 3d water. Tanauan bridge closed. Roads Tacloban may flood. Shelters Palo/Tanauan/Dulag open. Boats stop till warning ends. Radio on, hourly updates. N0CALL
```

The check cannot tell that "3 days" became "3d". It only requires every digit run (3, 06, 00, 1) to survive.

Reliability of that first run was poor. `deepseek-v4-flash` finished with `finish_reason: length` after 6,000 tokens in 43 to 46 s on 7 of 9 attempts across prompt versions (the client treats that as no answer, so the cut reply went out). On one attempt it answered in 147 tokens but wrote 266 bytes for a 250-byte limit, which the check rejected. With the final prompt, 1 of 3 attempts produced a usable rewrite.

### Squeeze model comparison, 29 Nov 2026

Each model got the same 9 over-budget texts (three texts, three attempts each, 4 s between calls, 256-byte budget, one pass, one request per attempt, 60 s timeout). The texts were the typhoon text above, a 6-line NOAA forecast and a wildfire notice, 330 to 440 bytes each. A success is an answer that passes `checkSqueeze`: at most 256 bytes and every digit run of the source kept.

| Model | Attempts | Successes | Typical result |
|---|---|---|---|
| `deepseek-v4-flash` | 9 | 0 to 2 | 7 of 9 hit the 6,000-token cap in 43 to 46 s; counted from the first run above, not rerun in this comparison |
| `gemma-4-26b-a4b-it` | 9 | 0 | every call took 26 to 28 s and returned no usable answer |
| `gemma-4-31b-it` | 9 | 3 | 172 to 173 bytes, 19 to 60 s, 4 timeouts |
| `qwen3.8-27b` | 9 | 1 | 177 bytes, 21 to 41 s |
| `glm-5.3-flash` | 9 | 3 | 192 to 254 bytes, 1 to 2 s |

`glm-5.3-flash` is the fastest by 20 times. Its failures were two kinds. HTTP 429 from the shared key (3 of 9 in the raw probe), and answers that ignore the character limit: asked for 179 characters on a 440-byte wildfire notice it wrote 282 to 290 bytes. It also dropped digit runs on number-dense texts (for example 24, 9 and 2 in the wildfire notice), which the code check rejects.

### Squeeze with number list and up to three passes

`src/adaption.ts` now sends `glm-5.3-flash` the digit runs of the source in the prompt ("These numbers must stay, each as its own digits: ...") and asks up to three times, for at most 70%, 50% and 40% of the budget. A later pass shortens the previous answer when that answer still kept every number, and starts from the source again when it did not. The check in code is unchanged.

Without the number list, two passes gave 5 of 12 and then 6 of 12 on the same three texts. With the list and three passes, the final run gave 12 of 12.

| Run | Model | Attempts | Successes | Bytes of the successes | Requests per attempt |
|---|---|---|---|---|---|
| 29 Nov, number list, up to 3 passes | `glm-5.3-flash` | 12 | 12 | 127 to 237, median 180 | 1 for 11 attempts, 2 for 1 |

The run waited for `retry-after` on HTTP 429 and counted each wait-and-resend as part of the same request, because the key is shared with other work. The gateway client still does not retry a 429, so a rate-limited squeeze sends the cut reply as before. The measured rate is for calls that reach the model. Twelve texts is a small sample, and all of them were number-dense.

## Free text to a template line

Input (a line that matches no template):

```
hey can u tell my sister at ana.r@example.com that we are safe at the school shelter, roads closed
```

Ghost line sent (122 bytes). Today's ghost line is `ERR:NO TEMPLATE KEY:WX:97035 N0CALL`.

```
ERR:NO TEMPLATE KEY:EMAIL:ana.r@example.com:Safe at school shelter:We are safe at the school shelter, roads closed. N0CALL
```

An earlier prompt returned `EMAIL:ana.r@example.com::we are safe ...` with an empty subject. The parser rejected it and the ghost line stayed `WX:97035`. The prompt now says SUBJECT and BODY are both required.

## Claim check

Source: the typhoon text above.

- Rewrite `Typhoon, Leyte: 3 m surge by 06:00. Go to Palo school, Route 1. Water for 3 days. Coast road closed.` returned `[]`.
- Rewrite `Typhoon, Leyte: 3 m surge by 06:00. Go to Palo school. Boats leave at 07:00 from Palo pier.` returned `["Boats leave at 07:00 from Palo pier"]`.

## Rate limit and fallbacks seen live

The API allows 25 requests per minute on this key (`x-ratelimit-limit: 25`, then HTTP 429 with `retry-after`). The key was shared with other work during these runs, so most first attempts got 429 and the smoke script waited `retry-after` before retrying. The gateway client does not retry: a 429, a timeout or a `length` cut-off is a failed step, and the reply is the one the model-free path sends. The first live runs, made while the key was rate limited, sent the English replies, the cut reply and the example ghost line for exactly that reason. After a burst of calls the API also answered 403 for a few minutes.
