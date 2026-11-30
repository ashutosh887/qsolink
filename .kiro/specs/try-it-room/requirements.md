# Requirements: try-it-room

The public site lets a visitor key lines at the live gateway without knowing the templates. The full console lives in one place, the radio room on `/demo`. The home page carries a one-line card that hands the visitor to it. The room builds lines, explains each exchange in plain words, guides four missions and can fill the screen.

## Glossary
- **Radio room**: the console on `/demo` (`site/src/components/radio-room.tsx`).
- **Composer**: the line builder (`site/src/lib/compose.ts`): five templates with labelled fields.
- **Exchange**: one keyed line with its reply, link status and decisions (`site/src/lib/session.ts`).
- **Mission**: a guided task that is done only when a real gateway reply satisfies it (`site/src/lib/missions.ts`).

## R1 One room
1. THE full console SHALL appear on `/demo` only. THE home page SHALL show a one-line card that shares the session log with the room.
2. THE room SHALL state once, behind an info button in its header, how the demo differs from a live station (`site/src/components/demo-info.tsx`). THE footer and the other pages SHALL NOT repeat it.

## R2 Line composer
1. THE composer SHALL build each of the five templates from labelled fields and SHALL NOT throw for any field text.
2. THE built line SHALL carry exactly the template's colon count: a colon typed into a field SHALL NOT add a field.
3. WHEN every required field is filled with text of valid shape, THE built line SHALL parse in the gateway parser.
4. WHEN a field is blank after cleaning, THE composer SHALL list it as missing.
5. THE `PRI:` and `FMT:` modifiers SHALL apply only to MSG and EMAIL.

## R3 Ghost-line hint
1. WHEN the gateway answers with a ghost line, THE room SHALL offer the line named after `KEY:`, and Tab on an empty input SHALL fill it.
2. THE hint SHALL equal the corrected line the gateway names, for any ghost the gateway builds. A reply with no `KEY:` line SHALL offer nothing.

## R4 Plain-English explanation
1. FOR any exchange, THE explanation SHALL be non-empty plain text and SHALL NOT throw.
2. WHEN the link lost the exchange, THE explanation SHALL say it was lost, whatever the reply text says.
3. WHEN the reply is the Part 97 refusal, THE explanation SHALL say business traffic.

## R5 Missions
1. THERE SHALL be four missions: forecast, ask, radiogram and recover.
2. A failed, ghost or empty reply SHALL NOT mark a mission done.
3. THE recover mission SHALL need the corrected line keyed after a real ghost, not a repeat of the same line.
4. FOLDING a list of exchanges SHALL give the same result as advancing one exchange at a time.

## R6 Session
1. THE session SHALL keep at most 20 exchanges, newest last, in `sessionStorage`.
2. A corrupt, non-array or invalid stored entry SHALL be dropped without throwing. WHERE storage throws or is absent, THE room SHALL still work.
3. THE first line a browser keys SHALL get one automatic second try when the link spoils it, once per browser.

## R7 Console checks and link
1. THE room SHALL list the gateway's decisions (template, budget, Part 97) under each reply, and a summary SHALL count the passes or name the blocked checks.
2. THE link constants in the room SHALL equal the `hf300` values in `src/budget.ts`.
3. THE keyed response SHALL be validated: a bad shape SHALL read as offline, and only valid decisions SHALL be kept.
4. THE local commands HELP, CLEAR and HISTORY SHALL run in the browser and never reach the gateway.

## R8 Sound
1. THE room SHALL play sound only after the visitor turns it on and confirms.
2. THE Bell 103 burst SHALL frame each byte as a start bit, eight data bits LSB first and a stop bit, at 300 baud, so its duration matches the airtime from `src/budget.ts`.

## R9 Full screen and touch
1. THE room SHALL fill the screen on request with the Fullscreen API, or a fixed overlay where the API is missing, and Esc SHALL leave it.
2. AT a 390 px width, THE controls SHALL be at least 44 px tall, and the pages SHALL pass axe at AA. These two are checked in a browser, not by a unit test.
