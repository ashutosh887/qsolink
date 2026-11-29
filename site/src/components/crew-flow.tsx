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
    <ol className="grid border-t xl:grid-cols-5">
      {STEPS.map((s, i) => (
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
