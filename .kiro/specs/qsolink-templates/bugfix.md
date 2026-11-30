# Bugfix: runtime hooks fired in every Kiro session in the workspace

## Current behaviour
- WHEN a developer chats with Kiro in this repository THEN the system ran the QSOLink `UserPromptSubmit` template hook on the developer's message and injected a ghost line (`MALFORMED. Call send_reply ...`) into the development session.

## Expected behaviour
- WHEN a developer chats with Kiro in this repository THEN the system SHALL NOT run the QSOLink runtime hooks.
- WHEN the `qsolink` agent handles an operator line THEN the system SHALL run the template, byte budget and Part 97 hooks.

## Unchanged behaviour
- WHEN the `qsolink` agent calls `@reply/send_reply` with a reply over budget or without the callsign THEN the system SHALL CONTINUE TO block the call with exit code 2.
- WHEN the `qsolink` agent receives a malformed line THEN the system SHALL CONTINUE TO put the ghost line into context.

## Fix
The hooks moved from the workspace file `.kiro/hooks/qsolink.json` (since removed) into the `hooks` field of `.kiro/agents/qsolink.json`, which scopes them to that agent. Verified live: a headless `qsolink` run on `wx:97035` logged the template, budget and Part 97 hooks and replied `ERR:CASE KEY:WX:97035 N0CALL`.
