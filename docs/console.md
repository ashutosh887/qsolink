# Demo: the radio room

The [demo page](https://qsolink.vercel.app/demo) is the radio room. It sends each line to the live gateway and shows the reply on a 300-baud link model with fades and drops. Answers use live NOAA and Wikipedia data. The info button in the room header lists the demo notes: how the link model behaves, that MSG and EMAIL are acknowledged and nothing is stored or sent, whether this gateway has an aprs.fi key (the public demo does, so POS answers), and the caps on model steps. The home page has a card with three real lines that carries its session to the room.

The room has these parts:

- **Start here.** A strip of four missions: get a forecast, make a mistake and fix it, send an emergency radiogram, and ask a question. Each mission loads one line and ticks only when a real gateway reply satisfies it. The fix mission needs the corrected line keyed after a real ghost line.
- **Composer.** Builds a line from a template and its labelled fields, with `PRI:`, `FMT:ICS213` and `LANG:` controls, or takes a whole line typed in the raw field. A line is sent only when you press Send. A line over the byte budget shows its size and airtime before you send it.
- **What the last reply meant.** A rail panel that reads the last reply in plain words, including what to key next after a ghost line, a refusal, or a line the link lost. Dictionary tokens in the reply are expanded.
- **Checks.** Under that reading, the three decisions the gateway made on the last reply: template (parsed or blocked), budget (bytes against the budget) and Part 97 (signed, or the reason it was blocked). The list is open on wide screens and collapsed on phones.
- **Ghost line hint.** After a ghost reply, Use fills the corrected line. Tab on an empty input does the same, then Enter sends it.
- **History and commands.** Up and Down recall earlier lines. `HELP` lists the templates, `CLEAR` empties the log and `HISTORY` lists the lines keyed in this session. They run in the browser and never reach the gateway.
- **Disaster day.** Keys five scripted lines (WX, HFAsk, MSG, POS and one mistake) to the live gateway. A line the link loses is keyed again, up to three tries. The last line ends in a ghost line that the script accepts.
- **Full screen.** The primary button in the room header. It fills the display with the room, and keeps keyboard focus inside it. Esc leaves it. Where a browser has no Fullscreen API, a fixed overlay stands in.
- **Sound.** Off until you turn it on and confirm a dialog. It then plays one Bell 103 style FSK burst per reply, 300 baud, 2025 and 2225 Hz. The burst is short by default, and Full reply plays the whole reply.

The session keeps at most 20 exchanges in `sessionStorage`. The first line a browser keys gets one automatic second try when the link spoils it.

The room is specified in `.kiro/specs/try-it-room/`. Its six properties are TR-1 to TR-6.

## Site

The site has six pages: `/`, `/demo`, `/how`, `/results`, `/kiro` and `/crew`, listed in `site/src/pages.ts`. Each page loads only its own code and carries its own title, description and JSON-LD. `site/public/llms.txt` and `site/public/llms-full.txt` give the same facts as plain text. A header toggle switches between a dark and a light theme. It follows the system setting until you choose one.

The site is React, Vite, Tailwind and shadcn/ui, prerendered to static HTML in `site/dist`. Build it with `npm run build:site`.
