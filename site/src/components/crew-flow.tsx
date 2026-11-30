// The two paths through the Crew app: one inbox line to a dashboard row, and the hourly net log.
type Step = { title: string; path: string; body: string };

const STEPS: Step[] = [
  { title: "Inbox", path: "data/inbox/W1AW.txt", body: "One operator line per file. The file name starts with the callsign." },
  { title: "Poll", path: "scripts/poll.py", body: "Crew runs the script every 60 s. It starts node src/poll.mjs and makes no model call." },
  { title: "Gateway", path: "POST /api/key", body: "The poller sends the line to QSOLink and gets back a reply or a ghost line." },
  { title: "Outbox", path: "data/outbox/W1AW.txt", body: "The reply goes to a file of the same name. The inbox file moves to data/inbox/done/." },
  { title: "Dashboard", path: "data/traffic.jsonl", body: "One row per exchange. The Crew page reads the rows through the app's backend." },
];

const NET_STEPS: Step[] = [
  { title: "Traffic log", path: "data/traffic.jsonl", body: "The rows the poller wrote since the last net-log entry, plus the replies in data/outbox/." },
  { title: "Count", path: "scripts/net-log.py", body: "Crew runs the script every hour. It starts node src/net-log-run.mjs and makes no model call." },
  { title: "Entry", path: "data/net-log.jsonl", body: "One JSON entry for the window, and the latest after-action summary in data/net-log.txt." },
  { title: "Report", path: "dashboard and gateway-keeper", body: "The Crew page shows the latest entry. The keeper agent reads net-log.txt and quotes it." },
];

function Flow({ steps, cols }: { steps: Step[]; cols: string }) {
  return (
    <ol className={`grid border-t ${cols}`}>
      {steps.map((s, i) => (
        <li key={s.title} className="border-b py-5 xl:border-b-0 xl:border-r xl:px-5 xl:py-6 xl:first:pl-0 xl:last:border-r-0">
          <p className="text-[13px] font-medium text-muted-foreground tabular-nums">Step {i + 1}</p>
          <h3 className="mt-1 text-[18px] font-semibold tracking-tight">{s.title}</h3>
          <p className="mt-2 font-mono text-[13px] break-words text-foreground">{s.path}</p>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

export const CrewFlow = () => <Flow steps={STEPS} cols="xl:grid-cols-5" />;
export const NetLogFlow = () => <Flow steps={NET_STEPS} cols="xl:grid-cols-4" />;
