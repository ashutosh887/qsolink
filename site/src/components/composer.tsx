// The line builder: pick a template, fill its labelled fields, see the exact line and its airtime, then key it.
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CornerDownLeft } from "lucide-react";
import { buildLine, PRIORITIES, TEMPLATES, type TemplateId, type Values } from "@/lib/compose";
import { airSeconds, LANG_CODES } from "@/lib/console";
import { cn } from "@/lib/utils";

export const FOCUS = "focus-visible:ring-2 focus-visible:ring-term-ghost/70 focus-visible:outline-none";
const FIELD = cn("block w-full rounded-md border border-term-line bg-term-2 px-3 py-2 font-mono text-[16px] text-term-ink placeholder:text-term-dim sm:text-[14px]", FOCUS, "focus-visible:border-term-ghost");
const LABEL = "mb-1 block font-sans text-[13px] font-medium text-term-ink";
export const PANEL_TITLE = "m-0 font-sans text-[13px] font-semibold text-term-dim";

const utf8 = new TextEncoder();

// `posNote` is one line about POS read from the last POS reply this visit; null until there is one.
export function Composer({ locked, onKey, posNote }: { locked: boolean; onKey: (line: string) => void; posNote: string | null }) {
  const [tpl, setTpl] = useState<TemplateId>("WX");
  const [values, setValues] = useState<Record<string, Values>>({ WX: { zip: "97035" } });
  const [extras, setExtras] = useState({ pri: "", ics: false, lang: "" });
  const pickRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const template = TEMPLATES.find((t) => t.id === tpl) ?? TEMPLATES[0]!;
  const mine = values[tpl] ?? {};
  const rg = !!template.radiogram;
  const built = buildLine(template, mine, extras);
  const bytes = utf8.encode(built.line).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (locked || built.missing.length) return;
    onKey(built.line);
  };

  // Roving radio group: arrow keys move the choice, one tab stop for the group.
  const onPickKey = (e: KeyboardEvent, i: number) => {
    const n = TEMPLATES.length;
    const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % n : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + n) % n : -1;
    if (to < 0) return;
    e.preventDefault();
    const t = TEMPLATES[to];
    if (t && !locked) { setTpl(t.id); pickRefs.current[to]?.focus(); }
  };

  return (
    <form onSubmit={submit} autoComplete="off" className="grid gap-4">
      <div>
        <h2 className={PANEL_TITLE} id="pick-title">What do you want to ask?</h2>
        <div role="radiogroup" aria-labelledby="pick-title" className="mt-2 grid grid-cols-3 gap-1.5 lg:grid-cols-2">
          {TEMPLATES.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => { pickRefs.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={tpl === t.id}
              tabIndex={tpl === t.id ? 0 : -1}
              aria-disabled={locked}
              onClick={() => { if (!locked) setTpl(t.id); }}
              onKeyDown={(e) => onPickKey(e, i)}
              className={cn(
                "flex min-h-[3.25rem] flex-col items-start justify-center rounded-md border px-3 py-1.5 text-left transition-colors aria-disabled:opacity-60",
                FOCUS,
                tpl === t.id ? "border-term-ghost bg-term-ghost/10 text-term-ink" : "border-term-line bg-term-2 text-term-ink hover:bg-term-line",
              )}
            >
              <span className="font-sans text-[14px] font-semibold">{t.name}</span>
              <span className="font-mono text-[11.5px] text-term-dim">{t.id}:</span>
            </button>
          ))}
        </div>
        <p className="mt-2 mb-0 font-sans text-[13px] text-term-dim">{template.what}.</p>
        {tpl === "POS" && posNote && <p className="mt-1 mb-0 font-sans text-[13px] text-term-warn">{posNote}</p>}
      </div>

      <div className="grid gap-3">
        {template.fields.map((f) => {
          const id = `f-${tpl}-${f.id}`;
          return (
            <div key={f.id}>
              <label htmlFor={id} className={LABEL}>{f.label}</label>
              <input
                id={id}
                value={mine[f.id] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [tpl]: { ...v[tpl], [f.id]: e.target.value } }))}
                placeholder={f.placeholder}
                maxLength={f.max}
                inputMode={f.inputMode}
                readOnly={locked}
                spellCheck={false}
                autoCapitalize="off"
                aria-describedby={`${id}-hint`}
                className={FIELD}
              />
              <p id={`${id}-hint`} className="mt-1 mb-0 font-sans text-xs text-term-dim">{f.hint}</p>
            </div>
          );
        })}
      </div>

      <fieldset className="m-0 grid min-w-0 gap-3 rounded-md border border-term-line p-3">
        <legend className={cn(PANEL_TITLE, "px-1")}>Add to the line</legend>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
          <div>
            <label htmlFor="pri" className={LABEL}>Priority (PRI)</label>
            <select id="pri" value={rg ? extras.pri : ""} disabled={!rg} aria-disabled={locked} onChange={(e) => { if (!locked) setExtras((x) => ({ ...x, pri: e.target.value })); }} className={cn(FIELD, "disabled:opacity-60")}>
              <option value="">None</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="lang" className={LABEL}>Reply language (LANG)</label>
            <select id="lang" value={extras.lang} aria-disabled={locked} onChange={(e) => { if (!locked) setExtras((x) => ({ ...x, lang: e.target.value })); }} className={FIELD}>
              <option value="">English</option>
              {LANG_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <label className={cn("flex min-h-11 items-center gap-2.5 self-end font-sans text-[13px]", rg ? "text-term-ink" : "text-term-dim")}>
            <input type="checkbox" checked={rg && extras.ics} disabled={!rg} aria-disabled={locked} onChange={(e) => { if (!locked) setExtras((x) => ({ ...x, ics: e.target.checked })); }} className="size-4 accent-[var(--term-ghost)]" />
            ICS-213 layout (FMT)
          </label>
        </div>
        <p className="m-0 font-sans text-xs text-term-dim">{rg ? "Priority and the ICS-213 layout go on messages and emails. A language works on every template." : "Priority and the ICS-213 layout are for Message and Email. Pick one of those to turn them on."}</p>
      </fieldset>

      <div>
        <p className={PANEL_TITLE}>The line you will key</p>
        <p id="built-line" className="mt-1.5 mb-0 rounded-md border border-term-line bg-term px-3 py-2.5 font-mono text-[13.5px] break-all text-term-ink">{built.line}</p>
        <p className="mt-1.5 mb-0 font-sans text-xs text-term-dim">
          {built.missing.length ? `Still needed: ${built.missing.join(", ")}.` : `${bytes} bytes up, about ${airSeconds(bytes).toFixed(1)} s on air.`}
        </p>
      </div>
      <button
        type="submit"
        aria-disabled={locked || built.missing.length > 0}
        aria-describedby="built-line"
        className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-md bg-term-ghost px-4 font-sans text-[15px] font-semibold text-term transition-[filter] hover:brightness-110 aria-disabled:cursor-not-allowed aria-disabled:opacity-45", FOCUS, "focus-visible:ring-offset-2 focus-visible:ring-offset-term")}
      >
        Key this line
        <CornerDownLeft className="size-4" aria-hidden="true" />
      </button>
    </form>
  );
}
