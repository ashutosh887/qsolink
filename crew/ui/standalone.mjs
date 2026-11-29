// Plain-DOM version of the traffic page for `npm run dashboard` outside Crew. Text only, never HTML.
const COLUMNS = ["time", "callsign", "template", "bytes", "ghost line"];
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? "", className: cls ?? "" });

const health = document.getElementById("health");
const stats = document.getElementById("stats");
const body = document.getElementById("rows");
document.getElementById("head").append(...COLUMNS.map((c) => el("th", c)));

async function refresh() {
  try {
    const [t, s] = await Promise.all([fetch("api/traffic").then((r) => r.json()), fetch("api/status").then((r) => r.json())]);
    stats.replaceChildren(el("span", `messages: ${t.summary.total}`), el("span", `ghost lines: ${t.summary.ghosts}`), el("span", `avg reply: ${t.summary.avgBytes} bytes`));
    health.textContent = !s ? "gateway: no poll yet" : s.ok ? `gateway: answering, ${s.pending} pending` : `gateway: down (${s.error}), ${s.pending} pending`;
    health.className = s ? (s.ok ? "ok" : "bad") : "";
    body.replaceChildren(
      ...t.rows.map((r) => {
        const tr = el("tr", "", r.status === "ok" ? "" : "ghost");
        for (const v of [r.time, r.callsign, r.template, String(r.bytes), r.ghost ?? ""]) tr.append(el("td", v));
        return tr;
      }),
    );
  } catch {
    health.textContent = "dashboard cannot reach its data endpoint";
    health.className = "bad";
  }
}

refresh();
setInterval(refresh, 10_000);
