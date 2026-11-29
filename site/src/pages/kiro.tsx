// Built with Kiro: the specs, runtime hooks, agent, steering, MCP servers and the development tools behind QSOLink.
import type { ReactNode } from "react";
import { Code } from "@/components/code-block";
import { Ext } from "@/components/ext";
import { PageHead, BLOB, TREE } from "@/components/layout";

// Verbatim from .kiro/agents/qsolink.json, hooks[1].
const BUDGET_HOOK = `{
  "name": "Byte budget",
  "description": "Blocks any reply over the band's byte budget before it airs (exit 2).",
  "trigger": "PreToolUse",
  "matcher": "@reply/send_reply",
  "action": {
    "type": "command",
    "command": "node .kiro/hooks/scripts/budget.mjs"
  },
  "timeout": 10
}`;

// Verbatim from .kiro/specs/qsolink-templates/requirements.md (list numbers left out).
const EARS = [
  "WHEN a line matches `WX:<5-digit ZIP>`, THE gateway SHALL parse it as a WX request.",
  "THE gateway SHALL NOT ask the operator a follow-up question for any line.",
];

// The three hooks in .kiro/agents/qsolink.json.
const HOOKS: { name: string; when: string; does: string; script: string }[] = [
  { name: "Template check", when: "UserPromptSubmit", does: "Parses the line. A good line goes to the agent with its fields, the callsign and the byte budget. A bad line comes back as the ghost line the agent must send. CLI V3 cannot block at this trigger, so the hook prints the instruction instead.", script: "template.mjs" },
  { name: "Byte budget", when: "PreToolUse, @reply/send_reply", does: "Exits with code 2 when the reply is over the budget for the band. Kiro blocks the call and the agent has to rewrite.", script: "budget.mjs" },
  { name: "Part 97 check", when: "PreToolUse, @reply/send_reply", does: "Exits with code 2 when the reply has no callsign or carries business content.", script: "part97.mjs" },
];

const STEERING: [string, string][] = [
  ["part97.md", "The FCC Part 97 rules the agent checks before each reply. The runtime agent loads it."],
  ["product.md", "The five templates, the one-turn rule and the byte budget. The runtime agent loads it."],
  ["tech.md, structure.md", "Stack and folder layout, for development sessions."],
  ["crew-product.md", "Rules for the Crew app, loaded only when a file under crew/ is open."],
];

const DEV: { name: string; href: string; body: ReactNode }[] = [
  { name: ".kiro/hooks/dev-tests.json", href: `${BLOB}/.kiro/hooks/dev-tests.json`, body: "Three PostFileSave hooks. Saving the dictionary, the parser or the budget table runs the matching property tests." },
  { name: ".kiro/skills/add-template", href: `${TREE}/.kiro/skills/add-template`, body: "A skill that adds a sixth template step by step: parser, ghost lines, budget, Part 97 checks, spec, tests, proof set and README, with a check after each step." },
  { name: "powers/qsolink", href: `${TREE}/powers/qsolink`, body: "A power that packages the three MCP servers and the on-air-rules skill, so another Kiro workspace can install them." },
];

function Section({ id, title, lead, children }: { id: string; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-b">
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-12 sm:px-6 sm:py-16 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12">
        <div>
          <h2 id={id} className="text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-semibold tracking-[-0.03em]">{title}</h2>
          {lead && <p className="mt-3 text-[16px] leading-relaxed text-pretty text-muted-foreground">{lead}</p>}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

const C = ({ children }: { children: ReactNode }) => <code className="font-mono text-[0.9em] text-foreground">{children}</code>;

export function KiroPage() {
  return (
    <>
      <PageHead eyebrow="Built with Kiro" title="Kiro writes each reply. Hooks check it before it goes out.">
        Each operator line starts one headless kiro-cli turn. Hooks block replies that break the rules. Steering and specs define those rules.
      </PageHead>

      <Section id="h-agent" title="The agent" lead={<>Each operator line gets one turn and one reply, and the agent can call three MCP servers (tool servers for weather, positions and replies). It is defined in <Ext href={`${BLOB}/.kiro/agents/qsolink.json`}>.kiro/agents/qsolink.json</Ext>.</>}>
        <Code label="One inbound line">{'kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply "WX:97035"'}</Code>
        <div className="mt-6 max-w-2xl space-y-4 text-[16px] leading-relaxed text-muted-foreground">
          <p>Headless mode cannot ask for tool approval, so <C>--trust-tools</C> names the three QSOLink MCP servers and nothing else. The agent loads <C>part97.md</C>, <C>product.md</C> and the published dictionary in <C>dict/README.md</C>, and no other steering.</p>
          <p>Live runs with kiro-cli 3.7.0 are in <Ext href={`${BLOB}/docs/live-runs.md`}>docs/live-runs.md</Ext>, with each hook decision.</p>
        </div>
      </Section>

      <Section id="h-hooks" title="Hooks" lead="The hooks live in the agent file, so they run on every gateway reply and not in a development chat.">
        <ol className="divide-y border-y">
          {HOOKS.map((h, i) => (
            <li key={h.name} className="py-5">
              <div>
                <h3 className="text-[17px] font-semibold tracking-tight"><span className="mr-2 font-mono text-muted-foreground tabular-nums">{i + 1}.</span>{h.name} <span className="ml-2 font-mono text-[12.5px] font-normal text-muted-foreground">{h.when}</span></h3>
                <p className="mt-1.5 text-[15.5px] leading-relaxed text-muted-foreground">{h.does}</p>
                <p className="mt-1.5 font-mono text-[12.5px]"><Ext href={`${BLOB}/.kiro/hooks/scripts/${h.script}`}>.kiro/hooks/scripts/{h.script}</Ext></p>
              </div>
            </li>
          ))}
        </ol>
        <Code label=".kiro/agents/qsolink.json, the Byte budget hook" className="mt-6">{BUDGET_HOOK}</Code>
      </Section>

      <Section id="h-spec" title="Specs" lead="Requirements in EARS (a fixed sentence pattern for testable requirements), a design with correctness properties, and tasks.">
        <div className="max-w-2xl space-y-4 text-[16px] leading-relaxed text-muted-foreground">
          <p><Ext href={`${TREE}/.kiro/specs/qsolink-templates`}>qsolink-templates</Ext> covers the gateway. Its design lists 21 correctness properties, and fast-check tests each one over generated inputs, such as Property 1: for any string, <C>parse</C> returns a parsed request or exactly one ghost line, and never throws.</p>
        </div>
        <Code label=".kiro/specs/qsolink-templates/requirements.md" className="mt-6">
          {EARS.map((l, i) => <span key={l} className={i > 0 ? "mt-3 block" : "block"}>{l}</span>)}
        </Code>
        <div className="mt-6 max-w-2xl space-y-4 text-[16px] leading-relaxed text-muted-foreground">
          <p>The Property 8 test failed on three dictionary entries that made text longer: <C>compress("food")</C> returned <C>MEALS</C>, one byte more. Task 17 removed one entry and shortened two, and Property 8 now covers every entry.</p>
          <p><Ext href={`${TREE}/.kiro/specs/keep-gateway-answering`}>keep-gateway-answering</Ext> covers the Crew app, in 24 EARS requirements.</p>
        </div>
      </Section>

      <Section id="h-steering" title="Steering" lead={<>Rules in <Ext href={`${TREE}/.kiro/steering`}>.kiro/steering</Ext>.</>}>
        <dl className="divide-y border-y">
          {STEERING.map(([f, d]) => (
            <div key={f} className="grid gap-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-6">
              <dt className="font-mono text-[13.5px] font-semibold">{f}</dt>
              <dd className="text-[15.5px] leading-relaxed text-muted-foreground">{d}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="h-mcp" title="MCP servers" lead={<>Three stdio servers in <Ext href={`${TREE}/mcp`}>mcp/</Ext>, declared only in the agent file.</>}>
        <dl className="divide-y border-y">
          {([
            ["@noaa", "Forecasts and alerts from api.weather.gov, with a cached reply when NOAA is down."],
            ["@aprs", "Last known position from aprs.fi."],
            ["@reply", "send_reply, the one tool that sends the answer, plus send_email and store_message."],
          ] as const).map(([n, d]) => (
            <div key={n} className="grid gap-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-6">
              <dt className="font-mono text-[13.5px] font-semibold">{n}</dt>
              <dd className="text-[15.5px] leading-relaxed text-muted-foreground">{d}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="h-dev" title="Dev tools" lead="Tools for whoever works on QSOLink next.">
        <dl className="divide-y border-y">
          {DEV.map((d) => (
            <div key={d.name} className="grid gap-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-6">
              <dt className="font-mono text-[13.5px] font-semibold break-words"><Ext href={d.href}>{d.name}</Ext></dt>
              <dd className="text-[15.5px] leading-relaxed text-muted-foreground">{d.body}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="h-crew" title="Kiro Crew">
        <p className="max-w-2xl text-[16px] leading-relaxed text-muted-foreground">
          A Crew app in <C>crew/</C> polls the gateway's mailbox every minute, shows the traffic on a dashboard and notifies you when the gateway is down. <a href="/crew" className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">See the Crew app</a>.
        </p>
      </Section>
    </>
  );
}
