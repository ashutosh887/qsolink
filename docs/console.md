# Demo console

The demo page at https://qsolink.vercel.app/demo sends a line to the live gateway over a simulated 300-baud link with fades and drops. It uses live NOAA and Wikipedia data. The public function has no SMTP server and no mailbox, so EMAIL and MSG are acknowledged and nothing is stored or sent.

The console has these parts. The demo page is being redesigned, so check the page for the current layout.

- **Example chips.** A chip fills the input and never sends, so you can edit the line first. Examples cover weather, position, ask, message, email, radiogram, language and mistakes to try.
- **Status strip.** Band, mode, baud, byte budget, link state (idle, transmitting, receiving, fade, drop), station callsign and the airtime of the last exchange. Airtime is bytes x 10 bits (start, 8 data, stop) over the baud rate, from `airtimeSeconds` in `src/budget.ts`.
- **Tab accepts the ghost line.** After a ghost line, press Tab on an empty input to fill the line it names, then Enter to send it.
- **History.** Up and Down recall the lines you keyed earlier.
- **Local commands.** `HELP` lists the templates with examples, `CLEAR` empties the output and `HISTORY` lists the lines keyed in this session. They run in the browser and never reach the gateway.
- **Full screen.** Fills the display with the console. Esc leaves it. Where a browser has no Fullscreen API, a fixed overlay stands in.
- **Checks.** Under each reply, the three decisions the gateway made: template (parsed or blocked), budget (bytes against the budget) and Part 97 (signed, or the reason it was blocked).
- **Disaster day.** Keys five scripted lines (WX, HFAsk, MSG, POS and one mistake) to the live gateway. A line the simulated link loses is keyed again, up to three tries. The last line ends in a ghost line that the script accepts with Tab.
- **Sound.** Off until you turn it on and confirm a dialog. It then plays one Bell 103 style FSK burst per reply, 300 baud, 2025 and 2225 Hz. The burst is short by default, and Full reply plays the whole reply.

## Site

The site has six pages: `/`, `/demo`, `/how`, `/results`, `/kiro` and `/crew`, listed in `site/src/pages.ts`. Each page loads only its own code and carries its own title, description and JSON-LD. `site/public/llms.txt` and `site/public/llms-full.txt` give the same facts as plain text. A header toggle switches between a dark and a light theme. It follows the system setting until you choose one.

The site is React, Vite, Tailwind and shadcn/ui, prerendered to static HTML in `site/dist`. Build it with `npm run build:site`.
