// The site's pages: path, the prerendered file it builds to, its nav label and its search metadata.
// `kind` picks the schema.org type written into each page's JSON-LD.
export interface PageMeta { path: string; file: string; label: string; title: string; description: string; kind: "WebPage" | "TechArticle" }

export const PAGES: readonly PageMeta[] = [
  { path: "/", kind: "WebPage", file: "index.html", label: "Home", title: "QSOLink: ask the internet over ham radio", description: "When the internet is down, a ham radio operator keys one line on HF and gets one signed reply that fits a 300-baud link. Built with Kiro." },
  { path: "/demo", kind: "WebPage", file: "demo.html", label: "Demo", title: "Try QSOLink: key one line", description: "Key a QSOLink line in the browser and watch the reply come back at 300 baud over a simulated HF link." },
  { path: "/how", kind: "TechArticle", file: "how.html", label: "How it works", title: "How QSOLink works", description: "Five line templates, a Kiro agent that answers once, ghost lines that fix typos and hooks that check every reply against the byte budget and FCC Part 97." },
  { path: "/results", kind: "TechArticle", file: "results.html", label: "Results", title: "QSOLink results", description: "200 requests, 30 malformed on purpose, 5 runs. QSOLink answered 98.8% of requests against 67.6% for the raw answer." },
  { path: "/kiro", kind: "TechArticle", file: "kiro.html", label: "Kiro", title: "How QSOLink is built with Kiro", description: "The spec, hooks, steering, MCP servers, skill and power behind QSOLink, and the headless kiro-cli agent that answers each line." },
  { path: "/crew", kind: "TechArticle", file: "crew.html", label: "Crew", title: "QSOLink on Kiro Crew", description: "A Kiro Crew app that polls the QSOLink mailbox every minute, writes an hourly net log, shows the traffic on a dashboard and notifies the owner when the gateway is down." },
];

// "/demo/", "/demo.html" and "/demo" all name the same page; unknown paths fall back to home.
export function pageFor(pathname: string): PageMeta {
  const p = pathname.replace(/\.html$/, "").replace(/\/index$/, "/").replace(/(.)\/$/, "$1") || "/";
  return PAGES.find((x) => x.path === p) ?? PAGES[0]!;
}

// One source for the visible FAQ on the home page and the FAQPage JSON-LD that prerender writes into its head.
export type FaqGroup = "About QSOLink" | "Using it" | "Kiro and the rules";
export const FAQ_GROUPS: readonly FaqGroup[] = ["About QSOLink", "Using it", "Kiro and the rules"];
export interface FaqItem { q: string; a: string; group: FaqGroup }

export const FAQ_ITEMS: readonly FaqItem[] = [
  { group: "About QSOLink", q: "What is QSOLink?", a: "QSOLink is a gateway between ham radio operators on HF and internet data. The operator keys one line and gets one reply of at most 256 bytes, signed with the station callsign." },
  { group: "About QSOLink", q: "Who is QSOLink for?", a: "QSOLink is for licensed amateur radio operators with HF privileges, for use when the internet is down. 366,243 US hams hold HF privileges (FCC data via ARRL, 26 Nov 2026)." },
  { group: "About QSOLink", q: "Does QSOLink transmit on the air?", a: "No. QSOLink simulates the radio link at 300 baud with fades and drops, and nothing transmits on air. The repository has an optional KISS transport for a TNC that is off by default, needs a licensed callsign and has not been tested against a real TNC or radio." },
  { group: "Using it", q: "What are the five QSOLink templates?", a: "WX:<ZIP> for a forecast, POS:<CALLSIGN> for a station position, EMAIL:<TO>:<SUBJECT>:<BODY> for a short email, MSG:<CALLSIGN>:<TEXT> for a message to a station, and HFAsk:<QUESTION> for a short answer with its source. MSG and EMAIL lines also accept PRI:EMERGENCY, PRI:PRIORITY, PRI:WELFARE or PRI:ROUTINE and FMT:ICS213 at the end. These are modifiers, not more templates." },
  { group: "Using it", q: "What happens when an operator keys a bad line?", a: "The gateway sends a ghost line that names the exact line to key next. The agent gets one turn and cannot ask a follow-up, so the ghost line carries the correction. In the proof run, 100% of first replies to 30 malformed lines named a line that parses." },
  { group: "Kiro and the rules", q: "How is Kiro used in QSOLink?", a: "A Kiro agent answers each message through headless kiro-cli. Hooks check the template, the byte budget and FCC Part 97 before a reply goes out. The repository also holds three specs, two of them with 31 correctness properties in total (24 for the templates, 7 for the model steps) checked by fast-check tests, steering files, three MCP servers, development hooks, a read-only Part 97 reviewer agent, a skill, a power and a Kiro Crew app that polls the gateway mailbox every minute and writes an hourly net log." },
  { group: "Using it", q: "What happens when NOAA is down?", a: "The gateway answers from the last good forecast for that ZIP and marks the reply CACHED with its age. In the outage replay, with NOAA stubbed as unreachable three hours after a warm pass, 34 of 34 distinct ZIPs from the proof set were answered from the cache. The NOAA side is a stand-in, so the run proves the replay path and not NOAA uptime. A ZIP never requested before the outage gets a ghost line." },
  { group: "Using it", q: "Is 256 bytes a protocol limit?", a: "No. The byte budget is QSOLink's own setting for 300-baud packet, kept in one per-mode table in src/budget.ts. The modes are hf300 (256 bytes), hf1200 (1024 bytes) and vara (4096 bytes)." },
  { group: "About QSOLink", q: "How well does it work?", a: "The proof run sends 200 requests, 30 of them malformed on purpose, over a simulated 300-baud link, in 5 runs. QSOLink answered 98.8% of requests within 3 round trips, against 67.6% for the raw source text. All replies fit 256 bytes and ended with the callsign. The run uses a stub agent, so it measures the gateway and not model quality." },
  { group: "Kiro and the rules", q: "Does QSOLink follow FCC Part 97?", a: "The design follows it. Every reply ends with the station callsign (97.119(a)), business traffic is refused (97.113(a)(2)-(3)), and the compression dictionary is published in the repository so anyone can expand a reply (97.309(a)(4)). A hook and the gateway code both enforce the callsign rule." },
  { group: "Using it", q: "How do I run QSOLink?", a: "Install Node 22.18 or newer, run npm install, then npm start in the repository and open http://localhost:8787. To answer with the Kiro agent instead of the direct agent, set QSOLINK_AGENT=kiro. The code is MIT licensed at github.com/ashutosh887/qsolink." },
];
