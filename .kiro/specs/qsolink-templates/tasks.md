# Tasks: qsolink-templates

- [x] 1. Budget table and `fitToBudget` (R3, R2.5)
- [x] 2. Template parser and ghost lines (R1, R2)
- [x] 3. Throttled transport with losses and per-byte fades
- [x] 4. Hook scripts: template, budget, part97, each with a recorded-event test (R2, R3, R4)
- [x] 5. Custom agent `qsolink.json` with agent-scoped hooks, run live in headless `kiro-cli`
- [x] 6. MCP servers: NOAA weather, APRS position, reply
- [x] 7. Gateway `handle(line)` joining parser, agent call and budget (P1-P4)
- [x] 8. Property-based tests with fast-check (earlier gateway P1-P5, now Properties 1 to 14 in design.md)
- [x] 9. Compression dictionary in `dict/` and HFAsk answers with a source (R5)
- [x] 10. Ghost lines repair mechanical slips into the operator's own line (R2.6, R2.7)
- [ ] 11. Live search source for HFAsk (R5)
- [ ] 12. EMAIL and MSG delivery through MailHog for the demo
- [x] 13. Parser properties P1 to P4: totality, ghost KEY parses, field round trip, faithful idempotent repair (R1, R2)
- [x] 14. Budget properties P5 to P7: fit, UTF-8, maximal cut, idempotence (R2.5, R3)
- [x] 15. Compression properties P8 to P10: idempotence, round trip, source shortening (R4.3, R5)
- [x] 16. Gateway properties P11 to P14: signed single line in every mode, business refusal (R3, R4)
- [x] 17. Decide whether to change `BLAZE`, `SMOKY`, `MEALS` in `dict/` so every entry shortens text. Decided: removed `BLAZE` (no token under 4 bytes is plain for "fire"; `WLDFIRE` and `FIREDPT` stay), `SMOKY` became `SMK`, `MEALS` became `FOD`; the test now requires every token to be shorter than its phrase.

