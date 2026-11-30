# Tasks: model-steps

- [x] 1. Client with `chat()`, null on any failure, and the three output checks (R2) — `test/adaption.test.ts`
- [x] 2. Squeeze with three passes and a number list (R3) — `test/adaption.test.ts`, MS-4
- [x] 3. Model table and the squeeze model choice (R4) — MS-7
- [x] 4. Quota with per-IP, hourly and daily caps and env parsing (R5.4 to R5.7) — MS-1, MS-2, MS-6
- [x] 5. `limitAdaption`: one unit per request, null when refused, `used` or `capped` (R5.1 to R5.3, R6.2) — MS-3
- [x] 6. Switch by `ADAPTION_API_KEY` and `QSOLINK_ADAPTION` (R1) — `test/adaption.test.ts`
- [x] 7. Number check properties (R2.2, R2.3) — MS-5
- [x] 8. Fix `QSOLINK_SQUEEZE_MODEL=toString` found by MS-7 (R4.4)
- [ ] 9. Turn the model steps on for the public site with the caps set, then record the live capped and used responses
