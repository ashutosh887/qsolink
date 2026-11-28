---
inclusion: always
---
# FCC Part 97 rules the agent follows before every reply

- Every reply ends with the station's callsign (47 CFR 97.119(a)).
- No business or employer traffic, and no communication for hire (97.113(a)(2)-(3)). Refuse with `ERR:PART97:NO BUSINESS TRAFFIC`.
- No encoding that obscures meaning (97.113(a)(4)).
- Any publicly documented technique is allowed (97.309(a)(4)). The compression dictionary is legal on air only because it is published. It lives in `dict/` in this repo and never changes without a commit.
- No regular traffic that other radio services could carry (97.113(a)(5)). Position QSOLink as an emergency and internet-down tool.
