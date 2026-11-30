# Winlink export

`GET /api/export/winlink` returns the stored MSG mailbox (`QSOLINK_MAILBOX`) as plain-text messages with a Winlink B2F address header. The code is in `src/winlink.ts` and the tests are in `test/winlink.test.ts`.

The format follows the B2F header spec. It has not been tested against Winlink Express, Pat or a Winlink CMS. No import into any Winlink program has been tried.

## Sources

- Winlink, "Winlink B2F message structure and FBB B2 forwarding protocol", last revised February 2018: [winlink.org/B2F](https://winlink.org/B2F)
- Pat's Go library, `fbb/message.go` in la5nta/wl2k-go (MIT): [fbb/message.go on GitHub](https://github.com/la5nta/wl2k-go/blob/master/fbb/message.go)

## What one message looks like

Every line ends with CRLF. This is the real output of `formatMessage` for a drill-mode ICS-213 radiogram:

```
Mid: Q0XYQVW0XHVV
Date: 2026/11/28 15:30
Type: Private
From: N0CALL
To: W1AW
Subject: EXERCISE - [EMERGENCY] QSOLINK MSG M3
Mbo: N0CALL
Body: 159
Content-Transfer-Encoding: 8bit
Content-Type: text/plain; charset=ISO-8859-1

ICS-213 GENERAL MESSAGE
NR: 3
PRECEDENCE: EMERGENCY
TO: W1AW
FROM: N0CALL
DATE/TIME: 281530Z

MESSAGE:
EXERCISE EXERCISE EXERCISE BRIDGE OUT ON ROUTE 9
```

## How each field is set

| Field | Value | Rule from the B2F page |
| --- | --- | --- |
| `Mid:` | 12 characters of A-Z and 0-9, from a SHA-256 of the message id, recipient and stored time. The same message always gets the same Mid. | Up to 12 characters, unique, on the first line. |
| `Date:` | The stored UTC time as `YYYY/MM/DD HH:MM`. An unreadable time becomes `1970/01/01 00:00`, so the message still exports. | UTC, `YYYY/MM/DD HH:MM`. |
| `Type:` | `Private`. | Private messages are addressed to end users. |
| `From:`, `Mbo:` | The station callsign that stored the message. | The originator, and the call of the originating station. |
| `To:` | The MSG recipient callsign. | At least one `To:`. |
| `Subject:` | `QSOLINK MSG <id>`, or the radiogram subject. `[PRECEDENCE]` goes in front when the radiogram has one, and `EXERCISE - ` goes first for drill traffic. It is cut at 128 characters. | Up to 128 characters. |
| `Body:` | The body's length in bytes. The CRLF after the body is not counted. | The exact count of characters in the body, not counting the closing CRLF. |
| `Content-Transfer-Encoding:`, `Content-Type:` | `8bit` and `text/plain; charset=ISO-8859-1`. | Not in the B2F page. Pat's `SetBody` writes these two headers, and the B2F page says unknown headers are ignored. |

After the headers come a blank line, the body and one CRLF.

## ICS-213 fields

A message stored with `FMT:ICS213` (`ICS213 NR<n> <precedence> TO:<call> FM:<call> DT:<ddhhmmZ> SUBJ:<subject> MSG:<text>`, from `renderRadiogram` in `src/templates.ts`) is written as labelled lines: NR, PRECEDENCE, TO, FROM, DATE/TIME, SUBJECT, then MESSAGE. A field that was not stored is left out. A message without `FMT:ICS213` keeps its stored text as the body.

## What is changed and what is not

The B2F page limits headers and the body to ASCII. The export changes only what that requires:

- Control characters (C0 and C1, other than line breaks in the body) are removed.
- Every line break in the body becomes CRLF.
- A character outside ASCII becomes `?`. MSG text from the parser is ASCII already, so this only affects a hand-edited mailbox file.
- Header values are one line, so a line break inside a header value becomes a space.

Nothing is escaped, encoded or compressed. Pat Q-encodes a non-ASCII subject (RFC 2047). The export never needs to, because the subject is already ASCII.

## The endpoint

- `GET /api/export/winlink` returns every message, oldest first, as `text/plain; charset=us-ascii`. Messages are joined by a separator line, `----- QSOLINK WINLINK EXPORT: MESSAGE <i> OF <n>, SPLIT HERE -----`, followed by CRLF. Cut the text at those lines to get one B2F message each. The output is not a zip, because a zip writer would need a dependency or a hand-written deflate and CRC.
- `GET /api/export/winlink?id=M3` returns that one message with no separator line, or 404.
- With `QSOLINK_MAILBOX` unset, the answer is 404 with `{"error":"QSOLINK_MAILBOX is not set"}`. Other methods get 405.
- The mailbox holds other people's traffic, so the export is for the station's own operator (`exportAllowed` in `src/winlink.ts`):
  - With `QSOLINK_EXPORT_TOKEN` set, only a request with `Authorization: Bearer <token>` gets the export. The token is compared in constant time.
  - Without a token, only a direct loopback client gets it: the socket is `127.0.0.1` or `::1`, the `Host` header is `localhost`, `127.0.0.1` or `[::1]`, and there is no `X-Forwarded-For` or `Forwarded` header. A reverse proxy or tunnel on the same machine is therefore refused unless you set a token, and so is a page that reaches the server through DNS rebinding.
  - On Vercel it always refuses. The public demo stores no mailbox anyway.

```
QSOLINK_MAILBOX=data/mailbox.jsonl npm start
curl -s http://127.0.0.1:8787/api/export/winlink > export.txt
```

Properties 29 and 30 of the templates spec cover the format and the access rule.

## Limits

- The export has not been tested against Winlink Express, Pat or a CMS.
- EMAIL is sent over SMTP and is not stored, so only MSG traffic is exported.
- There is no B2F compression (LZHUF) and no forwarding session. This is a file of message text, not a B2F transfer.
- Pat's `Message.Write` writes the body with no closing CRLF when a message has no attachments. The B2F page says the body ends with CRLF, and the export follows the B2F page.
