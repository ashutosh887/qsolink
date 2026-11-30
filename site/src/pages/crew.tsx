// Crew: the Kiro Crew app in crew/ that polls the gateway's mailbox, shows the traffic and reports when the gateway is down.
import { ScrollX } from "@/components/scroll-x";
import { Section } from "@/components/chapter";
import { Code } from "@/components/code-block";
import { CrewFlow, NetLogFlow } from "@/components/crew-flow";
import { Ext } from "@/components/ext";
import { PageHead, BLOB, TREE } from "@/components/layout";

const C = ({ children }: { children: React.ReactNode }) => <code className="font-mono text-[0.9em] text-foreground">{children}</code>;

const CREW = `${TREE}/crew`;

// Verbatim from crew/app.json, the "crons" array.
const CRONS = `"crons": [
  {
    "name": "poll-mailbox",
    "every": 60,
    "timeout": 170,
    "timeout_secs": 180,
    "script": "scripts/poll.py:run"
  },
  {
    "name": "net-log",
    "every": 3600,
    "timeout": 50,
    "timeout_secs": 60,
    "script": "scripts/net-log.py:run"
  },
  {
    "name": "keeper-check",
    "every": 3600,
    "agent": "gateway-keeper",
    "message": "Read ~/.kiro/crew/apps/qsolink-crew/data/status.json and data/net-log.txt (under $KIROCREW_HOME/apps/qsolink-crew/data/ if the gateway uses a custom data home). Your working folder is empty, so use those full paths. If status.json has ok true and is under 10 minutes old, reply with one line, and add one line quoting the top failure and ghost-line rate from net-log.txt if the file exists. Otherwise say which URL failed and why, and name the one command the owner should run.",
    "persistent_session": false
  }
]`;

// Verbatim data/net-log.txt from the 29 November 2026 local run, without the one header line.
const NETLOG = `Messages: 7 (WX 6, HFAsk 1)
Answered 5, ghost lines 2, refused by the poller 0. Ghost-line rate 28.6%.
Reply bytes: average 99, largest 125, budget 256 per reply. Budget use 38.8%. Over budget: 0.
Cached weather replies: 5.
Top failure: NO SOURCE (1).`;

// The notification text from crew/scripts/poll.py, with the values from the run in dashboard-down.png.
const NOTIFY = "QSOLink gateway is not answering: gateway unreachable: ECONNREFUSED. 1 line(s) wait in data/inbox/. Start it with `npm start` in the qsolink repo.";

// Commands from crew/README.md, Install.
const INSTALL: { step: string; cmd: string; note?: string }[] = [
  { step: "Start the gateway so the app has something to poll.", cmd: "npm start        # QSOLink gateway on http://localhost:8787" },
  { step: "Install the app from the crew/ folder, or from the git URL with --subdirectory, then enable it.", note: "Crew blocks third-party app code until you trust the app from the App Store prompt in its dashboard.", cmd: "kirocrew app install ./crew\nkirocrew app install https://github.com/ashutosh887/qsolink.git --subdirectory crew\nkirocrew app enable qsolink-crew" },
  { step: "Put a line in the mailbox. The next poll answers it.", cmd: "mkdir -p ~/.kiro/crew/apps/qsolink-crew/data/inbox\necho \"WX:97035\" > ~/.kiro/crew/apps/qsolink-crew/data/inbox/W1AW.txt" },
];

// From crew/README.md, Verified: checked on 28, 29 and 30 November 2026 against Kiro Crew 0.13.1.
const CHECKED = [
  "The app installed and enabled, and registered the crons, the gateway-keeper agent and the backend. kirocrew cron list shows poll-mailbox every 1m and keeper-check every 1h.",
  "A triggered poll answered WX, POS, HFAsk and EMAIL lines, and gave each bad line a ghost line.",
  "With the gateway stopped, the run failed with ECONNREFUSED, the line stayed in the inbox and Crew raised a notification. After a restart the next run answered it.",
  "The hourly net log ran on 29 November 2026 against a local gateway with its NOAA access cut off. Seven lines gave the counts in the net log above, and the next window started where the first ended and counted none of the earlier rows.",
  "The backend returned 401 to an unsigned request and 200 through the Crew proxy.",
  "A keeper-check turn ran on 29 November 2026. The first run could not find the app folder, because the agent starts in an empty folder. After the cron message and agent prompt named the full path, the second run read status.json and replied: \"Gateway is up (http://localhost:8791), the status is 1 minute old, and 0 lines are pending.\"",
  "On 30 November 2026 the keeper-check turn ran inside a live Crew 0.13.1 gateway. It read status.json and net-log.txt and answered: \"Gateway is up, with 0 lines pending. Net log says: ghost-line rate 0%, top failure: none.\" Both numbers match the file as written.",
  "53 tests pass in crew/test/, including a property test that the net-log totals equal the sum of their parts. The poller tests use a fake gateway and a fake clock.",
];

function Shot({ src, alt, caption, className }: { src: string; alt: string; caption: string; className?: string }) {
  return (
    <figure className={className}>
      <ScrollX>
        <img src={src} alt={alt} width={1280} height={760} loading="lazy" className="w-full min-w-[640px] rounded-lg border bg-term sm:min-w-0 dark:border-white/15" />
      </ScrollX>
      <figcaption className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}

export function CrewPage() {
  return (
    <>
      <PageHead eyebrow="Kiro Crew" title="A Crew app keeps the gateway answering.">
        QSOLink Gateway Keeper is an app for Kiro Crew, a Kiro tool that runs scheduled jobs and agents. Every minute it reads a mailbox folder, sends each line to the gateway and logs the reply. A page in Crew lists the traffic, and Crew sends you a notification when the gateway stops answering. Source: <Ext href={CREW}>crew/</Ext>.
      </PageHead>

      <section aria-label="The dashboard" className="border-b bg-muted/40">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-6 sm:py-14">
          <Shot
            src="/crew/dashboard.png"
            alt="The QSOLink page inside Kiro Crew. A green line reads gateway answering, 0 pending. Counters show 6 messages, 2 ghost lines and an average reply of 94 bytes. The traffic table lists six rows newest first with time, callsign, template and bytes; the EMAIL row from W6XYZ and the WX row from K1ABC show the ghost lines EMAIL:a@b.org:SUBJ:BODY and WX:97035."
            caption="The dashboard page in Kiro Crew 0.13.1 after a test run: six exchanges, two of them ghost lines that name the line to key next."
          />
        </div>
      </section>

      <Section id="h-flow" title="How a line moves" lead="The inbox folder stands in for the radio modem, called a TNC, that would hand lines to the gateway.">
        <CrewFlow />
      </Section>

      <Section id="h-down" title="When the gateway is down">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
          <div className="space-y-4 text-[16px] leading-relaxed text-muted-foreground">
            <p>A poll that cannot reach the gateway fails its run and sends you a Crew notification. The line stays in the inbox, and the next poll a minute later tries it again.</p>
            <p>Once an hour the <code className="font-mono text-[0.9em] text-foreground">gateway-keeper</code> agent reads <code className="font-mono text-[0.9em] text-foreground">data/status.json</code>. Its one goal is to keep the gateway answering. When the last poll failed, it names the failing URL and the one command to run.</p>
            <p>The manifest lists <code className="font-mono text-[0.9em] text-foreground">data</code> in <code className="font-mono text-[0.9em] text-foreground">agentReadOnlyDirs</code>, so the agent can read the mailbox and cannot change it.</p>
            <p>A poll also watches its own clock. It starts a request only when a full request timeout still fits in its 160 s budget, so Crew never kills it halfway through a request.</p>
          </div>
          <div className="min-w-0 space-y-5">
            <figure>
              <img src="/crew/dashboard-down-status.png" alt="The top of the QSOLink page in Kiro Crew with the gateway stopped. A red line reads gateway down: gateway unreachable: ECONNREFUSED, 1 pending. The counters show 5 messages, 2 ghost lines and an average reply of 94 bytes." width={1180} height={200} loading="lazy" className="w-full rounded-lg border bg-term dark:border-white/15" />
              <figcaption className="mt-3 text-[14px] leading-relaxed text-muted-foreground">The same page with the gateway stopped. One line waits in the inbox. <Ext href="/crew/dashboard-down.png">Full screenshot</Ext>.</figcaption>
            </figure>
            <p className="rounded-lg border bg-muted/50 px-4 py-3 font-mono text-[13px] leading-relaxed text-foreground">{NOTIFY}</p>
            <p className="text-[14px] leading-relaxed text-muted-foreground">The text <code className="font-mono text-[0.9em] text-foreground">scripts/poll.py</code> sends, filled in with the error from that run.</p>
          </div>
        </div>
      </Section>

      <Section id="h-netlog" title="An hourly net log" lead="Radio nets keep a log of who sent what. The net-log cron does the same for the gateway. Code does all the counting. The keeper agent only reports the result.">
        <NetLogFlow />
        <div className="mt-8 max-w-3xl space-y-4 text-[16px] leading-relaxed text-muted-foreground">
          <p>Each entry covers its own window, so a row is counted once. The script reads <C>data/outbox/</C> for the reason behind each ghost line and for weather replies marked CACHED. An hour with no traffic writes nothing.</p>
          <p>The entry counts messages per template, ghost lines and the ghost-line rate, reply bytes against the byte budget, cached weather replies and the top failure. The keeper agent quotes <C>data/net-log.txt</C> in its hourly reply and never recomputes a number.</p>
        </div>
        <Code label="data/net-log.txt, from a local run" className="mt-6 max-w-3xl">{NETLOG}</Code>
      </Section>

      <Section id="h-manifest" title="Three crons in the manifest" lead={<>The poll and the net log are script crons, so they cost no model turn. The hourly check is an agent cron. All three come from <Ext href={`${BLOB}/crew/app.json`}>crew/app.json</Ext>.</>}>
        <Code label="crew/app.json" className="max-w-3xl">{CRONS}</Code>
      </Section>

      <Section id="h-install" title="Install" lead="You need Kiro Crew 0.13.0 or later and Node 22.18 or later.">
        <ol className="max-w-3xl space-y-8">
          {INSTALL.map((s, i) => (
            <li key={s.step} className="min-w-0">
              <div>
                <p className="text-[16px] leading-relaxed"><span className="mr-2 font-mono font-semibold text-muted-foreground tabular-nums">{i + 1}.</span>{s.step}</p>
                <Code label="shell" className="mt-3">{s.cmd}</Code>
                {s.note && <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{s.note}</p>}
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-3xl text-[16px] leading-relaxed text-muted-foreground">
          To run a poll now, find the job id with <code className="font-mono text-[0.9em] text-foreground">kirocrew cron list</code> and run <code className="font-mono text-[0.9em] text-foreground">kirocrew cron trigger</code> with it. You can also run the poller and the dashboard without Crew; see <Ext href={`${BLOB}/crew/README.md`}>crew/README.md</Ext>.
        </p>
      </Section>

      <Section id="h-checked" title="What we checked" lead="On 28 and 29 November 2026, against Kiro Crew 0.13.1 and a local QSOLink gateway.">
        <ul className="max-w-3xl divide-y border-y">
          {CHECKED.map((c) => <li key={c} className="py-4 text-[16px] leading-relaxed">{c}</li>)}
        </ul>
        <p className="mt-6 max-w-3xl text-[16px] leading-relaxed text-muted-foreground">
          The keeper-check turn used a throwaway Crew home with a signed-in kiro-cli, and the gateway on a spare port. That test home keeps the app outside ~/.kiro/crew, so its cron message was edited to the test path. The default path in the manifest was not run on a default home. The spec for this app is <Ext href={`${BLOB}/.kiro/specs/keep-gateway-answering/requirements.md`}>keep-gateway-answering</Ext>.
        </p>
      </Section>
    </>
  );
}
