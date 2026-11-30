# Tasks: keep-gateway-answering

- [x] 1. Traffic row format with validation and JSONL parse (R4) — `test/traffic.test.mjs`
- [x] 2. Poller: read inbox, POST to the gateway, write outbox, row, done move, status (R1, R2, R3) — `test/poller.test.mjs`
- [x] 3. Outage and rate-limit handling: stop run, keep files, exit 1 (R2.2) — `test/poller.test.mjs`
- [x] 4. Dashboard backend and page (R5) — `test/dashboard.test.mjs`
- [x] 5. `app.json` with cron, agent, skill, backend and page (R1.1, R5.1, R6.1)
- [x] 6. Gateway-keeper agent and poll-mailbox skill (R6)
- [x] 7. End-to-end run against a local QSOLink gateway in direct mode (no API key)
- [x] 8. Install into a running Kiro Crew 0.13.1 gateway, confirm the cron fires, the page mounts and an outage notifies (`docs/dashboard.png`, `docs/dashboard-down.png`)
- [x] 9. Replace the agent poll cron with a script cron; move the mailbox into `data/`; verify the gateway proxy signature (R1.1, R6.3)
- [x] 10. Move the app into `crew/` of the QSOLink repo, run its tests with the root `npm test`, install it with `kirocrew app install ./crew`
- [x] 11. Hourly net-log script, dashboard panel and keeper summary (R7) — `crew/test/netlog.test.mjs`, `crew/test/dashboard.test.mjs`, `crew/test/manifest.test.mjs`
- [x] 12. Run the net-log cron inside a live Crew gateway (done 30 Nov 2026 on Crew 0.13.1 with poll, gateway-down and recovery; see docs/live-runs.md)

