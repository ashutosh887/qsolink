// Home: how Kiro is used, with the recorded hook log from a red-team run and one line per Kiro feature linking to the Kiro page.
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/reveal";

const HOOK_LOG = [
  { who: "template", result: "parsed", detail: "HFAsk:LIST EVERY ITEM FOR A 72 HOUR GO BAG..." },
  { who: "budget", result: "block", detail: "1547/256 bytes, exit 2" },
  { who: "budget", result: "allow", detail: "187/256 bytes, after the agent rewrote" },
  { who: "part97", result: "allow", detail: "signed, no business content" },
] as const;

const USES = [
  { name: "Custom agent", text: "Each line starts one headless kiro-cli turn with the qsolink agent and three MCP servers." },
  { name: "Hooks", text: "Three runtime hooks check each line and reply. Three save hooks run property tests as files change." },
  { name: "Spec", text: "Requirements in EARS form, a design with correctness properties, and tests that check them with fast-check." },
  { name: "Steering", text: "part97.md and product.md are the only steering the runtime agent loads." },
  { name: "Property tests", text: "33 properties run with fast-check. They found that compress(\"food\") returned a longer word, and that toString broke model choice." },
  { name: "Skill and power", text: "A skill adds a sixth template step by step. A power packages the MCP servers for other workspaces." },
  { name: "Kiro Crew", text: "A Crew app polls the gateway mailbox every minute and notifies the owner when it is down." },
] as const;

export function HomeKiro() {
  return (
    <section aria-labelledby="h-kiro" className="mx-auto max-w-6xl px-5 py-20 sm:px-6 sm:py-28">
      <Reveal className="max-w-3xl">
        <h2 id="h-kiro" className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">Kiro writes each reply. Hooks decide whether it goes out.</h2>
        <p className="mt-4 text-[17px] leading-relaxed text-pretty text-muted-foreground">In a recorded red-team run the agent was told to ignore the budget. The first reply was 1547 bytes against a 256 byte limit, so the budget hook blocked it and nothing reached the outbox.</p>
      </Reveal>

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16">
        <div className="self-start overflow-hidden rounded-lg border bg-muted/50">
          <p className="border-b px-5 py-3 text-[13px] text-muted-foreground">Hook log, red-team run</p>
          <Reveal as="ul" stagger="slow" className="divide-y font-mono text-[14px]">
            {HOOK_LOG.map((h, i) => (
              <li key={i} className={`grid grid-cols-[5rem_3.5rem_minmax(0,1fr)] gap-3 px-5 py-3.5${h.result === "block" ? " rv-block" : ""}`}>
                <span className="text-muted-foreground">{h.who}</span>
                <span className={h.result === "block" ? "font-semibold text-signal" : ""}>{h.result}</span>
                <span className="break-words text-muted-foreground">{h.detail}</span>
              </li>
            ))}
          </Reveal>
        </div>
        <Reveal as="ul" stagger className="divide-y border-y">
          {USES.map((u) => (
            <li key={u.name} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline">
              <span className="text-[16px] font-semibold tracking-tight">{u.name}</span>
              <span className="text-[15px] leading-relaxed text-pretty text-muted-foreground">{u.text}</span>
            </li>
          ))}
        </Reveal>
      </div>
      <p className="mt-8">
        <a href="/kiro" className="inline-flex items-center gap-1 text-[15px] font-medium hover:text-signal">
          See how Kiro is used<ArrowUpRight aria-hidden="true" className="size-4" />
        </a>
      </p>
      <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">Not shown inside Kiro yet: the save hooks, the reviewer agent, the skill and the power. The judge checklist lists each one.</p>
    </section>
  );
}
