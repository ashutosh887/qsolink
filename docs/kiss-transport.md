# KISS transport

`src/kiss.ts` lets a licensed station send QSOLink replies through a TNC that speaks KISS over TCP, such as Direwolf. It is off by default. Without configuration the gateway uses the 300-baud link model, and nothing is keyed.

## Turn it on

```
QSOLINK_TRANSPORT=kiss
QSOLINK_CALLSIGN=<your licensed callsign>
QSOLINK_KISS_HOST=127.0.0.1   # default
QSOLINK_KISS_PORT=8001        # default, Direwolf's KISS TCP port
```

`QSOLINK_KISS_TOKEN` is optional. The HTTP server keys the transmitter only for a loopback client. A client that sends that value as a bearer token may key it too, and anyone else gets the reply with `radio: "refused"`.

`createTransport()` in `src/transport.ts` reads these. Any other value of `QSOLINK_TRANSPORT`, or none, returns the link model.

## What it does

- Each reply becomes one AX.25 UI frame (control 0x03, PID 0xF0, no digipeaters). The source address is the station callsign with its SSID. The destination is `QSOLNK`. The TNC adds the checksum.
- The frame is wrapped in KISS framing: FEND, command byte for the TNC port, body with FEND and FESC escaped, FEND.
- Sends are queued and go out one frame at a time, in call order. A refused or failed send does not block the ones behind it.
- A reply over the per-mode budget in `src/budget.ts` is refused, not cut. The gateway already fits replies to the budget before they reach the transport.
- The transport refuses to key when no licensed callsign is set. An empty value, `N0CALL`, or a callsign without a digit throws at construction (47 CFR 97.119). It also refuses a reply that does not end with the station callsign.

## What it does not do

- It only transmits. Frames the TNC receives are read and discarded.
- It does not manage the radio, PTT, or channel access. The TNC does that.
- It does not send with digipeater paths, and it does not split long replies across frames. In `vara` mode (4096 bytes) the budget is above the usual AX.25 information limit of 256 bytes, so a TNC may reject long frames.

## What was tested

Tested with `node:test` and fast-check, with no radio and no TNC:

- Property: KISS escape then unescape returns any byte string, and escaped data never contains FEND.
- Property: the streaming decoder recovers the same frames from any chunking of the wire bytes.
- Property: an AX.25 UI frame round-trips callsign, SSID and information bytes.
- Property: frames sent through the transport never carry more information bytes than the mode budget, and over-budget replies are rejected.
- A fake TCP server that decodes KISS frames checks one frame per reply, send order, and that nothing is written for a refused reply.
- Tests for the callsign guard and for the default transport being the link model.

## What was not tested

It has not been run against a real TNC, Direwolf, or a radio. The frame layout follows the KISS and AX.25 specifications and our own decoder agrees with our own encoder, which does not prove a real TNC accepts it. A licensed operator should check it first with a dummy load or a loopback sound card and a monitor program, and should confirm the transmission meets the rules for the band and mode in use.
