---
inclusion: fileMatch
fileMatchPattern: "crew/**"
---

# Crew app

`crew/` is the Kiro Crew app that keeps the QSOLink gateway answering. It polls `data/inbox/*.txt`, sends each line to the gateway at `QSOLINK_URL` + `/api/key` and stores what comes back.

- The app never answers lines itself. One line per inbox file, one reply per outbox file, one traffic row per reply. No follow-up questions.
- Every reply ends with the station callsign (47 CFR 97.119(a)). Every failure is a ghost line that names the next line to key.
- No business traffic (97.113(a)(2)-(3)). The gateway refuses it, and this app does not route around that.
- The link is simulated. Nothing transmits on air. Say so wherever results are shown.
- Node 22.18 or later, plain ESM `.mjs`, no build step, no runtime dependencies. Tests use `node:test`.
- `crew/app.json` uses only fields from https://kiro.dev/docs/crew/apps/manifest or the App Kit manifest reference. Paths in `ui.*` are relative to `crew/ui/`; every other path is relative to `crew/`.
- This app needs no secrets. `crew/data/` contents and `.env` are never committed.
- Change the traffic row only together with `rowProblems`, its tests, requirement R4 in `.kiro/specs/keep-gateway-answering/` and the README table in `crew/`.
