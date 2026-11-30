---
name: on-air-rules
description: Rules for writing or checking a QSOLink reply to a ham radio operator over HF, and for using the noaa, aprs and reply tools. Use when answering a WX, POS, EMAIL, MSG or HFAsk line, writing a ghost line, fitting a reply to a byte budget, signing with a callsign, or checking FCC Part 97 compliance.
compatibility: The tools run the Node servers in mcp/ of a QSOLink checkout, which is not copied by the install. Set QSOLINK_HOME to the checkout path before starting Kiro. Needs Node 22.18 or newer. aprs.fi needs APRS_FI_KEY.
metadata:
  repository: https://github.com/ashutosh887/qsolink
---

# QSOLink on-air rules

An operator keys one line over HF at 300 baud. The agent gets one turn and sends one reply. A round trip takes minutes, so the agent never asks a follow-up question.

## The five templates

`WX:<ZIP>`, `POS:<CALLSIGN>`, `EMAIL:<TO>:<SUBJECT>:<BODY>`, `MSG:<CALLSIGN>:<TEXT>`, `HFAsk:<QUESTION>`. The parser in `src/templates.ts` decides whether a line is valid. Do not re-judge it. If the hook output says MALFORMED, send the ghost line it gives and nothing else.

## Tools

| Template | Tool | Server |
| --- | --- | --- |
| WX | `get_weather` | noaa |
| POS | `get_position` | aprs |
| EMAIL | `send_email` | reply |
| MSG | `store_message` | reply |
| any | `send_reply`, called once, last | reply |

If a source returns NO SOURCE, reply `ERR:NO SOURCE KEY:<the operator's line>`.

## Reply rules

1. One line of plain text, no markdown.
2. At most the byte budget for the mode: 256 bytes for `hf300`, 1024 for `hf1200`, 4096 for `vara`. The table is `src/budget.ts`. Count bytes, not characters. A cut reply ends with `…TX CUT`.
3. The reply ends with the station callsign from `QSOLINK_CALLSIGN`. The callsign counts toward the budget.
4. A failure is one ghost line: `ERR:<REASON> KEY:<a line that parses>`. When the slip is mechanical (letter case, a space for the first colon, words before the template name) the KEY is the operator's own line, corrected. Otherwise the KEY is the template's example.

## FCC Part 97

See `references/part97.md` for the sections and what each one means for a reply. In short: sign every reply, refuse business traffic with `ERR:PART97:NO BUSINESS TRAFFIC`, hide nothing in the encoding, and use only the published dictionary in `dict/`.
