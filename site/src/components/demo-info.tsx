// The one place the demo states how it differs from a live station: an info button in the radio room header that opens a short panel of notes.
import { Info, X } from "lucide-react";
import { Popover } from "radix-ui";
import { FOCUS } from "@/components/composer";
import { cn } from "@/lib/utils";

const BTN = cn("inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-term-line bg-term-2 text-term-ink transition-colors hover:bg-term-line lg:min-h-9 lg:min-w-9", FOCUS);

// `noKey` is true once a reply from the gateway said the aprs.fi key is not set; the position note follows what the server reports.
export function DemoInfo({ noKey }: { noKey: boolean }) {
  const notes = [
    "The radio link is simulated: 300 baud with fades and drops. Nothing transmits on air.",
    "Weather comes live from NOAA and answers from Wikipedia.",
    "MSG and EMAIL are acknowledged here. Nothing is stored or sent.",
    noKey ? "This gateway reports no aprs.fi key set, so POS answers with a ghost line." : "POS reads the last position from aprs.fi, on demand, one lookup per line keyed.",
    "N0CALL is a placeholder callsign until the station sets its own.",
    "Model steps, such as LANG replies, run under hourly caps. When a cap is spent, the reply comes from plain code.",
  ];
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" aria-label="About this demo" title="About this demo" className={BTN}>
          <Info className="size-4 lg:size-3.5" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-[60] w-[min(22rem,calc(100vw-1.5rem))] rounded-xl border border-term-line bg-term p-4 font-sans text-term-ink shadow-[0_24px_60px_-24px_rgb(0_0_0/0.8)]"
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="m-0 text-[15px] font-semibold">About this demo</h2>
            <Popover.Close aria-label="Close" className={cn(BTN, "-mt-2 -mr-2 border-transparent bg-transparent")}>
              <X className="size-4" aria-hidden="true" />
            </Popover.Close>
          </div>
          <ul className="mt-2 mb-0 grid list-none gap-2 p-0 text-[13.5px] leading-snug text-term-ink/90">
            {notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
