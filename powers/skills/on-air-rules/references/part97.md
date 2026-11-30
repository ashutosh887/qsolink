# FCC Part 97 rules a QSOLink reply follows

- 47 CFR 97.119(a): every reply ends with the station callsign.
- 47 CFR 97.113(a)(2)-(3): no business or employer traffic and no communication for hire. Refuse with `ERR:PART97:NO BUSINESS TRAFFIC`, then the callsign.
- 47 CFR 97.113(a)(4): no encoding that obscures meaning.
- 47 CFR 97.309(a)(4): any publicly documented technique is allowed. The compression dictionary is legal on air because it is published in `dict/dictionary.json` and `dict/README.md`. Add no abbreviation that is not in that file.
- 47 CFR 97.113(a)(5): no regular traffic that other radio services could carry. QSOLink is for emergencies and for when the internet is down.

The repository enforces these in code (`src/part97.ts`) and in agent hooks (`.kiro/hooks/scripts/`). The hooks are a second check. They do not replace writing a compliant reply.
