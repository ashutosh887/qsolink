// The site's pages: path, the prerendered file it builds to, its nav label and its search metadata.
export interface PageMeta { path: string; file: string; label: string; title: string; description: string }

export const PAGES: readonly PageMeta[] = [
  { path: "/", file: "index.html", label: "Home", title: "QSOLink: ask the internet over ham radio", description: "When the internet is down, a ham radio operator keys one line on HF and gets one signed reply that fits a 300-baud link. Built with Kiro." },
  { path: "/demo", file: "demo.html", label: "Demo", title: "Try QSOLink: key one line", description: "Key a QSOLink line in the browser and watch the reply come back at 300 baud over a simulated HF link." },
  { path: "/how", file: "how.html", label: "How it works", title: "How QSOLink works", description: "Five line templates, a Kiro agent that answers once, ghost lines that fix typos and hooks that check every reply against the byte budget and FCC Part 97." },
  { path: "/results", file: "results.html", label: "Results", title: "QSOLink results", description: "200 requests, 30 malformed on purpose, 5 runs. QSOLink answered 98.8% of requests against 67.6% for the raw answer." },
  { path: "/kiro", file: "kiro.html", label: "Kiro", title: "How QSOLink is built with Kiro", description: "The spec, hooks, steering, MCP servers, skill and power behind QSOLink, and the headless kiro-cli agent that answers each line." },
  { path: "/crew", file: "crew.html", label: "Crew", title: "QSOLink on Kiro Crew", description: "A Kiro Crew app that polls the QSOLink mailbox every minute, shows the traffic on a dashboard and notifies the owner when the gateway is down." },
];

// "/demo/", "/demo.html" and "/demo" all name the same page; unknown paths fall back to home.
export function pageFor(pathname: string): PageMeta {
  const p = pathname.replace(/\.html$/, "").replace(/\/index$/, "/").replace(/(.)\/$/, "$1") || "/";
  return PAGES.find((x) => x.path === p) ?? PAGES[0]!;
}
