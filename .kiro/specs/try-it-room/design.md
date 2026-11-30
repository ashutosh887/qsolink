# Design: try-it-room

## Layers
```
site/src/components/radio-room.tsx   composer, chips, missions, explanation, checks, full screen, sound
  -> site/src/lib/compose.ts         buildLine, clean, ghostHint (R2, R3)
  -> site/src/lib/console.ts         chips, keyLine, response validation, local commands (R7)
  -> site/src/lib/explain.ts         plain-English meaning of an exchange (R4)
  -> site/src/lib/missions.ts        four missions, fold (R5)
  -> site/src/lib/session.ts         sessionStorage log, first-send allowance (R6)
  -> site/src/lib/bell103.ts         FSK schedule and opt-in playback (R8)
  -> POST /api/key                   the live gateway
```
The libraries are pure TypeScript with no DOM access, so `node:test` runs them next to the gateway parser. The components only draw.

## Decisions
- **Test the libraries against the real parser.** `compose.ts` is checked with `handle` and `parse` from `src/`, so the form and the gateway cannot drift.
- **One log, two views.** The home card and the room read the same session, so a line keyed on the home page appears in the room.
- **Missions read real replies.** A mission is done only when the gateway's own reply satisfies it, so a ghost line cannot count.

## Correctness properties
Each is a fast-check property unless noted. Numbered TR-1 to TR-6 so they do not collide with the gateway properties.

### Property TR-1: The line builder never throws and keeps the colon count
**Validates: R2.1, R2.2**. Test: `test/site-compose.test.ts` "buildLine never throws, and its colon count matches the template's fields" and "a colon typed into a field cannot add a field".

### Property TR-2: Filled fields build a parsable line
**Validates: R2.3, R2.4**. Test: `test/site-compose.test.ts` "filled fields of valid shape always build a line the gateway parser accepts" and "buildLine lists a field as missing exactly when it is blank after cleaning".

### Property TR-3: Arbitrary field text parses or gets a ghost whose KEY parses
**Validates: R2.1, R3.2**. Test: `test/site-compose.test.ts` "arbitrary field text either parses or fails with a ghost whose KEY parses" and "ghostHint returns the corrected line the gateway names, for any ghost the gateway builds".

### Property TR-4: Missions need real replies
**Validates: R5.2 to R5.4**. Test: `test/site-session.test.ts` "missions: a failed, ghost or empty reply never marks a mission done", "missions: recover needs the corrected line keyed after a real ghost, not a repeat of the same line" and "missions: fold equals advancing one exchange at a time, and ids are the four missions".

### Property TR-5: The session survives bad storage
**Validates: R6.1, R6.2**. Test: `test/site-session.test.ts` "session: add then load round-trips and keeps at most 20, newest last", "session: corrupt, non-array and invalid entries are dropped without throwing" and "session: storage that throws (private mode, none at all) never throws out".

### Property TR-6: Sound matches the budget's airtime
**Validates: R8.2, R7.2**. Test: `test/bell103.test.ts` "schedule length and duration match budget airtime for any text" and `test/console-chips.test.ts` "the console's link constants equal the budget module's hf300 values".

Other checks: `test/site-console.test.ts` covers R7.3 and R7.4 ("keyLine validates the response body...", "localCommand accepts help, ?, clear and history..."), `test/console-checks.test.ts` covers R7.1, and `test/site-session.test.ts` "explain never throws and always returns non-empty plain text" covers R4.1. R1 and R9 have no unit test; they are checked by eye and with axe in a browser.
