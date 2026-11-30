# FCC Part 97

How QSOLink applies the amateur radio rules. Back to the [README](../README.md).

The rules live in `.kiro/steering/part97.md` and `src/part97.ts`. The agent, the hooks and the gateway code all apply them.

| Section | Rule | How QSOLink applies it |
| --- | --- | --- |
| 47 CFR 97.119(a) | Identify with the callsign. | Every reply ends with the station callsign. A hook and the gateway code both enforce it. An empty callsign never counts as signed, and `XW1AW` does not match `W1AW`. |
| 97.113(a)(2)-(3) | No business or employer traffic, and no communication for hire. | Refused with `ERR:PART97:NO BUSINESS TRAFFIC`. The line is refused before the agent runs, and agent output with business content never goes out. |
| 97.113(a)(4) | No encoding that obscures meaning. | Compression is a published plain substitution. Encoded business text is refused, as below. |
| 97.309(a)(4) | Any publicly documented technique is allowed. | The compression dictionary is legal on air only because it is published. It lives in `dict/` and changes only through a commit. |
| 97.113(a)(5) | No regular traffic that other radio services could carry. | QSOLink is positioned as an emergency and internet-down tool. |

The business check folds a text before it matches. It removes accents and zero-width characters, maps look-alike Cyrillic and Greek letters to Latin, undoes leetspeak inside words that have a letter, and joins letters spread out with dots, dashes or spaces (`i.n.v.o.i.c.e`). The word list covers invoice, purchase order, quote for, on behalf of an employer, for hire, for pay, for profit, buy now, payroll, my employer, my boss, sale and promo. Part 97 bars traffic for pay or on behalf of an employer. It does not bar mentioning an employer or a sale, so "my employer closed the plant, all safe" and a garage sale notice pass.

**Encoded business text.** A line cannot hide business words in an encoding. `isBusiness` decodes base64, hex and URL-encoded blobs, and ROT13 text, and runs the same word list on what it finds. A decoded blob counts only when it reads as words. A line that is mostly an encoded blob is refused as obscured meaning even when no listed word appears. The tests in `test/part97-encoded.test.ts` encode each listed word four ways and check that every one is refused, and that no proof-set line, result string or dictionary token is a false positive.

The compression dictionary, the business check and the callsign check each have property tests. `.kiro/agents/part97-reviewer.json` checks a diff against these rules in development.
