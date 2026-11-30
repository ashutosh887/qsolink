# Templates, ghost lines and byte budgets

The line formats QSOLink accepts, the modifiers and reply languages, every ghost line and the byte budget per mode. Back to the [README](../README.md).

## More example exchanges

A reply in Tagalog:

```text
> WX:97035 LANG:TL
< WX 97035 GABI MAULAN 44F HANGIN 5MPH HILAGANG-SILANGAN. BUKAS MAINIT NA ARAW 49F HANGIN 3MPH. WALANG MGA BABALA. N0CALL
```

That reply is recorded in [docs/adaption-runs.md](adaption-runs.md): 119 bytes, produced by `nemotron-SEA-LION-v4.8-120b-a12b` from an English reply of 89 bytes, with every number kept. See [Recorded LANG:TL run](#recorded-langtl-run) for what runs with no key.

A refusal. Business traffic gets no `KEY:`, because no corrected line would be legal:

```text
> EMAIL:a@b.org:INVOICE:PAY MY INVOICE
< ERR:PART97:NO BUSINESS TRAFFIC N0CALL
```

A source that is down, with the line to try again. This is what a self-hosted gateway without `APRS_FI_KEY` answers to `POS:`. The public demo has a key, so there `POS:W1AW` answers with a real position (77 bytes in a live test on 30 Nov 2026):

```text
> POS:W1AW
< ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC
```

`N0CALL` is the default placeholder callsign. Set `QSOLINK_CALLSIGN` to your own.

## The five templates

| Template | Example line | Reply |
| --- | --- | --- |
| `WX:<ZIP>` | `WX:97035` | NOAA forecast and alerts for the ZIP. Live text, so the wording changes. |
| `POS:<CALLSIGN>` | `POS:W1AW` | Last known position from aprs.fi. Needs `APRS_FI_KEY` on a self-hosted gateway; the public demo has one. Replies end with `(data: aprs.fi)` before the callsign. Lookups are on demand only, over https, with User-Agent `qsolink/1.0`. |
| `HFAsk:<QUESTION>` | `HFAsk:WHERE IS SHELTER` | Short answer with its source. Six built-in emergency topics, then Wikipedia. The reply ends `SRC:en.wikipedia.org/wiki/<page>` and the callsign. |
| `MSG:<CALLSIGN>:<TEXT>` | `MSG:W1AW:BRIDGE OUT` | `QUEUED MSG TO W1AW N0CALL`, or `STORED MSG M1 FOR W1AW` when `QSOLINK_MAILBOX` is set. |
| `EMAIL:<TO>:<SUBJECT>:<BODY>` | `EMAIL:ops@example.org:ALL SAFE:AT SHELTER B` | `QUEUED EMAIL TO ops@example.org N0CALL`, or `SENT EMAIL TO ops@example.org N0CALL` when `QSOLINK_SMTP_HOST` is set. |

Parsing rules, from `parse` in `src/templates.ts`:

- `WX` takes a five-digit US ZIP. A ZIP that does not resolve gets `ERR:BAD ZIP`.
- `POS` and `MSG` take a callsign. A bad one gets `ERR:BAD CALLSIGN`.
- `EMAIL` needs an address, a subject and a body. A bad address gets `ERR:BAD ADDRESS`. A missing part gets `ERR:MISSING FIELD`.
- `HFAsk` needs a question.
- The body of `EMAIL` and `MSG` may contain colons. Only the first fields are split.

`HFAsk` answers are compressed with the [published dictionary](dictionary.md), carry a source tag and are checked like any other reply.

## Radiogram modifiers

`MSG` and `EMAIL` lines accept two optional tokens at the end:

- `PRI:EMERGENCY`, `PRI:PRIORITY`, `PRI:WELFARE` or `PRI:ROUTINE`, the ARRL radiogram precedences.
- `FMT:ICS213`, the ICS-213 General Message fields in one compact line.

These are modifiers on two templates. There are still five templates. `parse` in `src/templates.ts` reads them in the order keyed.

```text
> MSG:W1AW:BRIDGE OUT PRI:EMERGENCY FMT:ICS213
< QUEUED MSG TO W1AW ICS213 EMERGENCY N0CALL

> MSG:W1AW:HI PRI:URGENT
< ERR:BAD PRI EMERGENCY PRIORITY WELFARE ROUTINE KEY:MSG:W1AW:HI N0CALL

> WX:97035 PRI:EMERGENCY
< ERR:MODIFIER ONLY MSG EMAIL KEY:WX:97035 N0CALL
```

A bad or repeated modifier, or a modifier on another template, gets one ghost line whose `KEY:` parses. With a mailbox or SMTP server set, the recipient gets `renderRadiogram` output:

```text
ICS213 NR<n> <precedence> TO:<call> FM:<call> DT:<ddhhmmZ> SUBJ:<subject> MSG:<text>
```

Properties 22 to 24 of the templates spec cover the modifiers.

## Reply language

A trailing ` LANG:<code>` asks for the finished reply in another language. The codes are in `LANGS` in `src/templates.ts`.

| Code | Language |
| --- | --- |
| `TL` | Tagalog |
| `ID` | Bahasa Indonesia |
| `MS` | Bahasa Melayu |
| `VI` | Vietnamese |
| `TH` | Thai |
| `ES` | Spanish |

`LANG:` is a suffix, not a template. The rest of the line parses as usual. A bad code gets `ERR:BAD LANG TL ID MS VI TH ES` with the line to key. A code in the wrong case gets `ERR:CASE` with the fixed line. Translation is a [model step](model-steps.md): it runs only with a key set, passes a code check first, and falls back to English when the check fails. Receipts such as `QUEUED MSG` are never translated. The `translated` field of the JSON response says whether the reply was translated.

### Recorded LANG:TL run

Two recordings, kept apart because they ran differently.

With the model step, recorded in [docs/adaption-runs.md](adaption-runs.md) (a fixed agent supplied the English reply so NOAA was not a variable). Input `WX:97035 LANG:TL`; the reply was 119 bytes:

```text
WX 97035 GABI MAULAN 44F HANGIN 5MPH HILAGANG-SILANGAN. BUKAS MAINIT NA ARAW 49F HANGIN 3MPH. WALANG MGA BABALA. N0CALL
```

With no key, run on a local machine with the direct agent (`--direct`, no `kiro-cli`) and `ADAPTION_API_KEY` and `QSOLINK_ADAPTION` unset. The forecast came live from api.weather.gov, and the 300-baud link model carried the line and the reply. No model step ran, so the translation step was skipped and the reply stayed English:

```text
$ node src/cli.ts "WX:97035 LANG:TL" --direct
Tonight: Light Rain, 45F, wind 3 to 15 mph ENE Monday: Light Rain, 54F, wind 8 to 21 mph S ALERTS: Wind Advisory N0CALL
up 533 ms, down 3967 ms, 119 bytes
```

The 119 bytes are the English reply, not a translation. The `LANG:` suffix without a key never fails the line. It returns the English reply, still signed and within budget. The two 119-byte figures are a coincidence of the two replies.

## Ghost lines

A ghost line is the whole recovery protocol. It starts with `ERR:`, names the cause, gives `KEY:` and the exact line to send next, and ends with the callsign. The business-traffic refusal is the one `ERR:` reply with no `KEY:`.

| Failure | Ghost line |
| --- | --- |
| Missing separator | `ERR:SEPARATOR KEY:MSG:N4HUR:HI N0CALL` |
| Wrong case in the template name, callsign or ZIP | `ERR:CASE KEY:POS:W1AW N0CALL` |
| Stray spaces | `ERR:SPACES KEY:WX:97035 N0CALL` |
| Trailing punctuation | `ERR:PUNCTUATION KEY:WX:97035 N0CALL` |
| Words keyed before the template name | `ERR:EXTRA WORDS KEY:WX:97035 N0CALL` |
| No template name | `ERR:NO TEMPLATE KEY:WX:97035 N0CALL` |
| Unknown ZIP | `ERR:BAD ZIP KEY:WX:97035 N0CALL` |
| Bad or missing field | `ERR:BAD CALLSIGN`, `ERR:BAD ADDRESS` or `ERR:MISSING FIELD`, each with the template example |
| Bad modifier or language code | `ERR:BAD PRI ...`, `ERR:MODIFIER ONLY MSG EMAIL`, `ERR:BAD LANG ...` |
| Source unavailable | `ERR:NO SOURCE APRS KEY NOT SET KEY:POS:W1AW K1ABC` |
| Reply cut on the link | `ERR:TX CUT KEY:<the line you sent>` |
| Reply lost on the link | `ERR:LINK DROPPED KEY:<the line you sent>` |
| Business traffic | `ERR:PART97:NO BUSINESS TRAFFIC` |

Repair rules, from `src/templates.ts`:

- A slip is repaired when it is mechanical: letter case of the template name, callsign or ZIP, a space or semicolon where a colon belongs, extra spaces, trailing punctuation, or words keyed before the template name. The repaired line must pass the strict parser.
- A bare ZIP becomes `WX:<ZIP>`. A bare callsign becomes `POS:<CALLSIGN>`.
- A repair never guesses at content. When no mechanical repair parses, `KEY:` is the template example.
- A suggested line over 160 bytes is not offered, so the ghost line fits the slowest band.
- The `KEY:` line always parses (Property 2). Repair is faithful, and the repaired line repairs to itself (Properties 4, 25 and 26).

In the proof run, the line named by the ghost line for all 30 malformed requests passes the parser. For 14 of the 30 (46.7%), it is the operator's own line corrected. For the rest it is the template example.

## Byte budgets

All budgets live in one table in `src/budget.ts`. The 256-byte figure is QSOLink's setting for 300-baud packet. No protocol sets it. `QSOLINK_MODE` picks the mode.

| Mode | Byte budget | Baud in the link model | Airtime of a full reply |
| --- | --- | --- | --- |
| `hf300` (default) | 256 | 300 | 8.5 s |
| `hf1200` | 1024 | 1200 | 8.5 s |
| `vara` | 4096 | 4800 | 8.5 s |

Airtime is bytes times 10 bits (one start bit, 8 data bits, one stop bit) over the baud rate, from `airtimeSeconds`. An unknown `QSOLINK_MODE` is logged once and the default is used. The hook scripts read the same variable, so the hooks and the gateway enforce the same budget.

Budgets count bytes, not characters, and the code never cuts inside a UTF-8 sequence (Properties 5 to 7).
