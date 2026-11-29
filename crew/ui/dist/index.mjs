// Dashboard page for the QSOLink Crew app: the default export is a React component that Crew mounts.
// Hand-written ESM, no build step. react and @kirocrew/app-sdk resolve through the Crew host import map.
// Operator text is rendered as React text children, never as HTML.
import { createElement as h, useEffect, useState } from "react";
import { useAppApi } from "@kirocrew/app-sdk";
import { Badge, Card, CardTitle, EmptyState, PageHeader, StatCard } from "@kirocrew/app-sdk/ui";

const API = "/apps/qsolink-crew/api";
const REFRESH_MS = 10_000;
const TH = "text-left text-muted text-[12px] uppercase tracking-[.04em] px-2.5 py-2 border-b border-border font-medium";
const TD = "px-2.5 py-2 text-sm font-mono";

function Health({ status }) {
  if (!status) return h(Badge, { variant: "warn" }, "no poll yet");
  if (status.ok) return h(Badge, { variant: "ok" }, `gateway answering, ${status.pending} pending`);
  return h(Badge, { variant: "err" }, `gateway down: ${status.error}, ${status.pending} pending`);
}

export default function QsolinkTraffic() {
  const api = useAppApi();
  const [traffic, setTraffic] = useState(null);
  const [status, setStatus] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      Promise.all([api.get(`${API}/traffic`), api.get(`${API}/status`)])
        .then(([t, s]) => alive && (setTraffic(t), setStatus(s), setFailed(false)))
        .catch(() => alive && setFailed(true));
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const rows = traffic?.rows ?? [];
  const sum = traffic?.summary ?? { total: 0, ghosts: 0, avgBytes: 0 };
  return h(
    "div",
    null,
    h(PageHeader, { title: "QSOLink gateway", subtitle: "Simulated 300-baud link. Nothing here was transmitted on air." }),
    h(
      "div",
      { className: "px-6 pb-8 overflow-y-auto flex-1 min-h-0" },
      h("div", { className: "mb-4" }, failed ? h(Badge, { variant: "err" }, "dashboard cannot reach its data endpoint") : h(Health, { status })),
      h(
        "div",
        { className: "grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(150px,1fr))] mb-6" },
        h(StatCard, { label: "Messages", value: sum.total, accent: true }),
        h(StatCard, { label: "Ghost lines", value: sum.ghosts }),
        h(StatCard, { label: "Avg reply (bytes)", value: sum.avgBytes }),
      ),
      h(
        Card,
        null,
        h(CardTitle, null, "Traffic, newest first"),
        rows.length === 0
          ? h(EmptyState, { icon: "📻", title: "No traffic yet" })
          : h(
              "div",
              { className: "overflow-x-auto" },
              h(
                "table",
                { className: "w-full border-collapse table-striped" },
                h("thead", null, h("tr", null, ["time", "callsign", "template", "bytes", "ghost line"].map((c) => h("th", { key: c, className: TH }, c)))),
                h(
                  "tbody",
                  null,
                  rows.map((r) =>
                    h(
                      "tr",
                      { key: `${r.time}-${r.file}` },
                      h("td", { className: TD, title: r.time }, r.time.slice(11, 19) + "Z"),
                      h("td", { className: TD }, r.callsign),
                      h("td", { className: TD }, r.template),
                      h("td", { className: TD }, String(r.bytes)),
                      h("td", { className: TD }, r.ghost ? h(Badge, { variant: "warn" }, r.ghost) : ""),
                    ),
                  ),
                ),
              ),
            ),
      ),
    ),
  );
}
