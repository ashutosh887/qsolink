// Built with Kiro: the specs, runtime hooks, agent, steering, MCP servers and the development tools behind QSOLink.
import type { ReactNode } from "react";
import { Section } from "@/components/chapter";
import { ScrollX } from "@/components/scroll-x";
import { Code } from "@/components/code-block";
import { Ext } from "@/components/ext";
import { PageHead, BLOB, TREE, BLOG } from "@/components/layout";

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
  { name: ".kiro/hooks/dev-tests.json", href: `${BLOB}/.kiro/hooks/dev-tests.json`, body: "Seven PostFileSave hooks. Saving the dictionary, the parser, the budget table, the drill code, the Winlink export, the gateway or the model steps runs the matching test file." },
  { name: ".kiro/hooks/proof-on-save.json", href: `${BLOB}/.kiro/hooks/proof-on-save.json`, body: "A PostFileSave hook. Saving src/templates.ts or dict/dictionary.json replays the offline 200-request proof set, prints the share answered within 3 round trips and fails if it drops below the committed result. It writes no files." },
  { name: ".kiro/agents/part97-reviewer.json", href: `${BLOB}/.kiro/agents/part97-reviewer.json`, body: "A second custom agent for development only. It has read-only tools, loads part97.md, and a UserPromptSubmit hook gives it the uncommitted diff. It answers PASS, FAIL or NOT TOUCHED for each Part 97 rule and ends with a verdict. It never handles operator traffic." },
  { name: ".kiro/skills/add-template", href: `${TREE}/.kiro/skills/add-template`, body: "A skill that adds a sixth template step by step: parser, ghost lines, budget, Part 97 checks, spec, tests, proof set and README, with a check after each step." },
  { name: "powers", href: `${TREE}/powers`, body: "A power that packages the three MCP servers and the on-air-rules skill, so another Kiro workspace can install them." },
];

const SURFACES: [string, string, string][] = [
  ["CLI (kiro-cli 3.7.0 and 3.7.1)", "The runtime: one headless turn per operator line, with the agent-scoped hooks. Also the development agents, including the read-only reviewer.", ".kiro/agents/, docs/live-runs.md"],
  ["Crew (0.13.1)", "Runs the gateway unattended: a script cron polls the mailbox every minute, and a keeper agent reads the status file once an hour.", "crew/, .kiro/specs/keep-gateway-answering"],
  ["Spec files", "EARS requirements, design with properties and tasks for the gateway, the Crew app and the model steps.", ".kiro/specs/"],
  ["CI", "Runs the tests, the proof run and the site build; a live-agent job runs when KIRO_API_KEY is set.", ".github/workflows/ci.yml"],
];

const C = ({ children }: { children: ReactNode }) => <code className="font-mono text-[0.9em] text-foreground">{children}</code>;

// One row per Kiro feature in the rules. Every claim traces to a file in the repo or to docs/live-runs.md.
const CHECKLIST: { name: string; where: ReactNode; changed: ReactNode; open: ReactNode }[] = [
  {
    name: "Custom agents",
    where: <>Three in <C>.kiro/agents/</C>: <C>qsolink.json</C> (runtime), <C>qsolink-redteam.json</C> (hook test) and <C>part97-reviewer.json</C> (development, read-only).</>,
    changed: <>The runtime agent loads only two steering files, so development notes never reach an operator turn. The red-team agent has the same hooks and a prompt that tells it to ignore the rules, which made the hooks testable.</>,
    open: <>The reviewer agent ran headless in Kiro CLI 3.7.1 and returned a verdict per rule. Its diff hook script is also tested in <C>test/hook-scripts.test.ts</C>.</>,
  },
  {
    name: "Hooks",
    where: <>Three runtime hooks in <C>.kiro/agents/qsolink.json</C>, scripts in <C>.kiro/hooks/scripts/</C>. Four save hooks in <C>.kiro/hooks/</C>.</>,
    changed: <>In the red-team run the first reply was 1547 bytes against 256 and the budget hook blocked it. Another run was blocked for a missing callsign. Both are in <Ext href={`${BLOB}/docs/live-runs.md`}>docs/live-runs.md</Ext>. The hooks first lived in the workspace and fired in every development chat, so a bugfix spec moved them into the agent file.</>,
    open: <>The dictionary save hook fired in a Kiro CLI session. The other save hooks share its format and have not been triggered there. The template hook cannot block in CLI V3, so it prints the ghost line as an instruction.</>,
  },
  {
    name: "Spec-driven development",
    where: <>Four specs in <C>.kiro/specs/</C> (<C>qsolink-templates</C>, <C>model-steps</C>, <C>keep-gateway-answering</C>, <C>try-it-room</C>), each with requirements, design and tasks. <C>qsolink-templates</C> also has <C>bugfix.md</C>.</>,
    changed: <>49 properties across the four designs: templates 1 to 31, <C>MS-1</C> to <C>MS-7</C>, <C>KG-1</C> to <C>KG-5</C> and <C>TR-1</C> to <C>TR-6</C>. Tasks 17 and 8 record the two fixes the properties forced. Each requirement is an EARS sentence, and the property tests check the code against the design.</>,
    open: <>No vibe-coded version was built for comparison, so this page makes no speed claim.</>,
  },
  {
    name: "Steering",
    where: <>Files in <C>.kiro/steering/</C>. The runtime agent loads <C>part97.md</C> and <C>product.md</C>.</>,
    changed: <>The Part 97 rules sit in one file that the agent and the reviewer both read, so the callsign and business-traffic rules have one source.</>,
    open: <>No before and after comparison of Kiro's answers is recorded.</>,
  },
  {
    name: "MCP",
    where: <>Three stdio servers in <C>mcp/</C>: <C>@noaa</C>, <C>@aprs</C>, <C>@reply</C>. Declared only in the agent file.</>,
    changed: <>The agent reaches live forecasts and positions without code in the prompt. <C>@reply/send_reply</C> is the only way to answer, so two hooks can match that one tool.</>,
    open: <>The aprs.fi server needs a key. The public site has one set, so POS answers there are live. A self-hosted gateway without <C>APRS_FI_KEY</C> answers POS with a ghost line.</>,
  },
  {
    name: "Property-based testing",
    where: <>fast-check under node:test, in <C>test/</C>. 49 properties across four specs, plus red-team fuzz tests in <C>test/fuzz-*.test.ts</C>.</>,
    changed: (
      <>
        <p>Property 8 failed on <C>compress("food")</C>, which returned <C>MEALS</C>, one byte longer. <C>MS-7</C> failed on <C>toString</C> as a model name. Both are fixed and recorded in the specs.</p>
        <details className="mt-3">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Six bugs from the red-team fuzz tests</summary>
          <p className="mt-1">A separate red-team pass wrote fuzz tests for hostile input, body limits, the rate limit and prototype keys such as <C>__proto__</C>. It found six bugs in the gateway and server. All six are fixed and their tests now pass.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>A JSON body of <C>null</C>.</li>
            <li>A bad percent escape in the URL.</li>
            <li>A multibyte character split across body chunks.</li>
            <li>Control characters in a line.</li>
            <li>An agent that returned a non-string.</li>
            <li>A weak business-word check.</li>
          </ul>
        </details>
      </>
    ),
    open: <>The IDE's own property-test runner was not used.</>,
  },
  {
    name: "Skills and powers",
    where: <><C>.kiro/skills/add-template</C> and <C>powers</C>, which bundles the three MCP servers and an on-air rules skill.</>,
    changed: <>Both were written to hand the project to another Kiro workspace. Neither changed how this build was made.</>,
    open: <>The power installed and started its three MCP servers in Kiro CLI 3.7 (docs/kiro-power.md). No tool call went through it, and no IDE install was run.</>,
  },
  {
    name: "IDE, CLI, Web, Crew",
    where: <>CLI: the runtime and development agents. Crew: <C>crew/</C>, a mailbox poller and an hourly keeper.</>,
    changed: <>The CLI runs each operator line headless, which is what makes agent-scoped hooks possible. Crew runs the gateway unattended.</>,
    open: <>No IDE session or Kiro Web use is recorded. The Crew keeper-check turn ran only on a throwaway Crew home, not with the manifest's default paths, and its keeper-down branch has not run.</>,
  },
];

const TOC: [string, string][] = [["checklist", "Kiro features"], ["agent", "The agent"], ["hooks", "Hooks"], ["specs", "Specs"], ["steering", "Steering"], ["mcp", "MCP servers"], ["dev-tools", "Dev tools"], ["surfaces", "CLI, Crew and more"], ["crew", "Kiro Crew"]];

// A contents list pinned in the empty right half on wide screens.
function Rail() {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 hidden xl:block">
      <div className="mx-auto h-full max-w-6xl px-6">
        <nav aria-label="On this page" className="pointer-events-auto sticky top-24 float-right w-52 pt-16 text-[14px]">
          <p className="mb-3 font-mono text-[12px] tracking-wide text-muted-foreground uppercase">On this page</p>
          <ul className="space-y-0.5 border-l">
            {TOC.map(([a, t]) => (
              <li key={a}><a href={`#${a}`} className="-ml-px block border-l border-transparent py-1.5 pl-4 text-muted-foreground transition-colors hover:border-foreground hover:text-foreground">{t}</a></li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}


export function KiroPage() {
  return (
    <>
      <PageHead eyebrow="Built with Kiro" title="Kiro writes each reply. Hooks check it before it goes out.">
        Each operator line starts one headless kiro-cli turn. Hooks block replies that break the rules. Steering and specs define those rules.
      </PageHead>
      <div className="relative">
        <Rail />

      <Section id="h-checklist" anchor="checklist" title="Kiro features at a glance" lead="Each Kiro feature: where it lives in the repo, what it changed, and how far it has been run.">
        <ul className="max-w-3xl divide-y border-y">
          {CHECKLIST.map((c) => (
            <li key={c.name} className="py-5">
              <h3 className="text-[17px] font-semibold tracking-tight">{c.name}</h3>
              <dl className="mt-2 grid gap-y-2 text-[16px] leading-relaxed sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-x-6">
                <dt className="font-medium">In the repo</dt><dd className="text-muted-foreground">{c.where}</dd>
                <dt className="font-medium">What it changed</dt><dd className="text-muted-foreground">{c.changed}</dd>
                <dt className="font-medium">Status</dt><dd className="text-muted-foreground">{c.open}</dd>
              </dl>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="h-agent" anchor="agent" title="The agent" lead={<>Each operator line gets one turn and one reply, and the agent can call three MCP servers (tool servers for weather, positions and replies). It is defined in <Ext href={`${BLOB}/.kiro/agents/qsolink.json`}>.kiro/agents/qsolink.json</Ext>.</>}>
        <Code label="One inbound line" className="max-w-3xl">{'kiro-cli chat --v3 --no-interactive --agent qsolink --trust-tools=@noaa,@aprs,@reply "WX:97035"'}</Code>
        <div className="mt-6 max-w-3xl space-y-4 text-[16px] leading-relaxed text-muted-foreground">
          <p>Headless mode cannot ask for tool approval, so <C>--trust-tools</C> names the three QSOLink MCP servers and nothing else. The agent loads <C>part97.md</C>, <C>product.md</C> and the published dictionary in <C>dict/README.md</C>, and no other steering.</p>
          <p>Live runs with kiro-cli 3.7.0 and 3.7.1 are in <Ext href={`${BLOB}/docs/live-runs.md`}>docs/live-runs.md</Ext>, with each hook decision. The part97-reviewer agent and the save hook both ran in kiro-cli 3.7.1 (same file). The power install is recorded in <Ext href={`${BLOB}/docs/kiro-power.md`}>docs/kiro-power.md</Ext>.</p>
          <p>What those runs taught me about Kiro, with the error text and each fix, is in the blog post <Ext href={BLOG}>What I learned about Kiro by making it answer ham radio in one 256-byte turn</Ext>.</p>
        </div>
      </Section>

      <Section id="h-hooks" anchor="hooks" title="Hooks" lead="The hooks live in the agent file, so they run on every gateway reply and not in a development chat.">
        <ol className="max-w-3xl divide-y border-y">
          {HOOKS.map((h, i) => (
            <li key={h.name} className="py-5">
              <div>
                <h3 className="text-[17px] font-semibold tracking-tight"><span className="mr-2 font-mono text-muted-foreground tabular-nums">{i + 1}.</span>{h.name}<span className="mt-0.5 block font-mono text-[13px] font-normal text-muted-foreground">{h.when}</span></h3>
                <p className="mt-1.5 text-[16px] leading-relaxed text-muted-foreground">{h.does}</p>
                <p className="mt-1.5 font-mono text-[13px]"><Ext href={`${BLOB}/.kiro/hooks/scripts/${h.script}`}>.kiro/hooks/scripts/{h.script}</Ext></p>
              </div>
            </li>
          ))}
        </ol>
        <Code label=".kiro/agents/qsolink.json, the Byte budget hook" className="mt-6 max-w-3xl">{BUDGET_HOOK}</Code>
      </Section>

      <Section id="h-spec" anchor="specs" title="Specs" lead="Requirements in EARS (a fixed sentence pattern for testable requirements), a design with correctness properties, and tasks.">
        <div className="max-w-3xl space-y-4 text-[16px] leading-relaxed text-muted-foreground">
          <p><Ext href={`${TREE}/.kiro/specs/qsolink-templates`}>qsolink-templates</Ext> covers the gateway. Its design lists 26 correctness properties, and fast-check tests each one over generated inputs, such as Property 1: for any string, <C>parse</C> returns a parsed request or exactly one ghost line, and never throws.</p>
        </div>
        <Code label=".kiro/specs/qsolink-templates/requirements.md" className="mt-6 max-w-3xl">
          {EARS.map((l, i) => <span key={l} className={i > 0 ? "mt-3 block" : "block"}>{l}</span>)}
        </Code>
        <div className="mt-6 max-w-3xl space-y-4 text-[16px] leading-relaxed text-muted-foreground">
          <p>The Property 8 test failed on three dictionary entries that made text longer: <C>compress("food")</C> returned <C>MEALS</C>, one byte more. Task 17 removed one entry and shortened two, and Property 8 now covers every entry.</p>
          <p><Ext href={`${TREE}/.kiro/specs/keep-gateway-answering`}>keep-gateway-answering</Ext> covers the Crew app, in 24 EARS requirements.</p>
          <p><Ext href={`${TREE}/.kiro/specs/model-steps`}>model-steps</Ext> covers the optional model steps: output checks, squeeze passes, model choice and the request caps. It adds seven properties, <C>MS-1</C> to <C>MS-7</C>.</p>
          <p><C>MS-7</C> failed on the input <C>toString</C>: the alias table was a plain object, so <C>QSOLINK_SQUEEZE_MODEL=toString</C> returned a function instead of a model name. The lookup now uses <C>Object.hasOwn</C>. </p>
          <p>The design also records why the squeeze moved from <C>deepseek-v4-flash</C> (at most 2 of 9 live replies fit) to <C>glm-5.3-flash</C> with a number list and three passes (12 of 12).</p>
        </div>
      </Section>

      <Section id="h-steering" anchor="steering" title="Steering" lead={<>Rules in <Ext href={`${TREE}/.kiro/steering`}>.kiro/steering</Ext>.</>}>
        <dl className="max-w-3xl divide-y border-y">
          {STEERING.map(([f, d]) => (
            <div key={f} className="grid gap-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-6">
              <dt className="font-mono text-[14px] font-semibold">{f}</dt>
              <dd className="text-[16px] leading-relaxed text-muted-foreground">{d}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="h-mcp" anchor="mcp" title="MCP servers" lead={<>Three stdio servers in <Ext href={`${TREE}/mcp`}>mcp/</Ext>, declared only in the agent file.</>}>
        <dl className="max-w-3xl divide-y border-y">
          {([
            ["@noaa", "Forecasts and alerts from api.weather.gov, with a cached reply when NOAA is down."],
            ["@aprs", "Last known position from aprs.fi."],
            ["@reply", "send_reply, the one tool that sends the answer, plus send_email and store_message."],
          ] as const).map(([n, d]) => (
            <div key={n} className="grid gap-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-6">
              <dt className="font-mono text-[14px] font-semibold">{n}</dt>
              <dd className="text-[16px] leading-relaxed text-muted-foreground">{d}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="h-dev" anchor="dev-tools" title="Dev tools" lead="Tools for whoever works on QSOLink next.">
        <dl className="max-w-3xl divide-y border-y">
          {DEV.map((d) => (
            <div key={d.name} className="grid gap-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-6">
              <dt className="font-mono text-[14px] font-semibold break-words"><Ext href={d.href}>{d.name}</Ext></dt>
              <dd className="text-[16px] leading-relaxed text-muted-foreground">{d.body}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="h-surfaces" anchor="surfaces" title="CLI, Crew and the rest" lead="What each Kiro surface did in this build.">
        <div className="max-w-3xl">
          <ScrollX label="Scroll to see the full table">
          <table className="w-full min-w-[34rem] text-left text-[15px] sm:min-w-0">
            <thead className="border-y text-[13px] text-muted-foreground">
              <tr><th className="py-2 pr-4 font-medium">Surface</th><th className="py-2 pr-4 font-medium">Used for</th><th className="py-2 font-medium">Where to see it</th></tr>
            </thead>
            <tbody className="divide-y border-b align-top">
              {SURFACES.map(([a, b, c]) => (
                <tr key={a}><th scope="row" className="py-3 pr-4 font-medium">{a}</th><td className="py-3 pr-4 text-muted-foreground">{b}</td><td className="py-3 font-mono text-[13px] text-muted-foreground">{c}</td></tr>
              ))}
            </tbody>
          </table>
          </ScrollX>
        </div>
        <p className="mt-4 max-w-3xl text-[16px] leading-relaxed text-muted-foreground">Not used: Kiro Web, and the IDE's own property-test runner. The properties run with fast-check under node:test, and no IDE session is recorded in this repository.</p>
      </Section>

      <Section id="h-crew" anchor="crew" title="Kiro Crew">
        <p className="max-w-3xl text-[16px] leading-relaxed text-muted-foreground">
          A Crew app in <C>crew/</C> polls the gateway's mailbox every minute, shows the traffic on a dashboard and notifies you when the gateway is down. <a href="/crew" className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">See the Crew app</a>.
        </p>
      </Section>
      </div>
    </>
  );
}
