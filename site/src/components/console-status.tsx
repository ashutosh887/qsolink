// Status strip for the demo console: band, mode, baud, budget, link state, callsign and the last exchange's airtime.
import { cn } from "@/lib/utils";

export type LinkState = "idle" | "tx" | "rx" | "fade" | "drop";

const LINK_TEXT: Record<LinkState, string> = { idle: "idle", tx: "transmitting", rx: "receiving", fade: "fade", drop: "drop" };
const LINK_TONE: Record<LinkState, string> = {
  idle: "text-term-ink",
  tx: "text-term-warn",
  rx: "text-term-rx",
  fade: "text-term-warn",
  drop: "text-term-bad",
};

interface Props { link: LinkState; budget: number; callsign: string | null; airMs: number | null }

export function ConsoleStatus({ link, budget, callsign, airMs }: Props) {
  const cells: [string, string, string?][] = [
    ["40 m band", "7.070 MHz"],
    ["Mode", "HF packet"],
    ["Baud", "300"],
    ["Budget", `${budget} bytes`],
    ["Link", LINK_TEXT[link], LINK_TONE[link]],
    ["Station", callsign ?? "none yet"],
    ["Last airtime", airMs === null ? "none yet" : `${(airMs / 1000).toFixed(1)} s`],
  ];
  return (
    <dl aria-label="Link status" className="m-0 grid grid-cols-3 gap-x-4 gap-y-2 border-b border-term-line px-4 py-2.5 font-mono text-xs min-[520px]:grid-cols-4 lg:grid-cols-7">
      {cells.map(([k, v, tone]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[10.5px] tracking-wide text-term-dim uppercase">{k}</dt>
          <dd className={cn("m-0 truncate text-term-ink", tone)}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
