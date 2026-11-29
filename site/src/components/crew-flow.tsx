// The path one inbox line takes through the Crew app, from the mailbox file to the dashboard row.
const STEPS: { title: string; path: string; body: string }[] = [
  { title: "Inbox", path: "data/inbox/W1AW.txt", body: "One operator line per file. The file name starts with the callsign." },
  { title: "Poll", path: "scripts/poll.py", body: "Crew runs the script every 60 s. It starts node src/poll.mjs and makes no model call." },
  { title: "Gateway", path: "POST /api/key", body: "The poller sends the line to QSOLink and gets back a reply or a ghost line." },
  { title: "Outbox", path: "data/outbox/W1AW.txt", body: "The reply goes to a file of the same name. The inbox file moves to data/inbox/done/." },
  { title: "Dashboard", path: "data/traffic.jsonl", body: "One row per exchange. The Crew page reads the rows through the app's backend." },
];

export function CrewFlow() {
  return (
    <ol className="grid border-t sm:grid-cols-2 lg:grid-cols-5">
      {STEPS.map((s, i) => (
        <li key={s.title} className="border-b py-5 sm:pr-6 lg:border-b-0 lg:border-r lg:px-5 lg:py-6 lg:first:pl-0 lg:last:border-r-0">
          <p className="font-mono text-[12px] text-muted-foreground tabular-nums">Step {i + 1}</p>
          <h3 className="mt-1 text-[18px] font-semibold tracking-tight">{s.title}</h3>
          <p className="mt-2 font-mono text-[12.5px] break-words text-foreground">{s.path}</p>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}
