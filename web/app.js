// Browser side of the key-it-yourself page: keys a line, crawls the reply at 300 baud, plays modem tones, drives the panel.
"use strict";
(() => {
  const EXAMPLES = [
    ["WX:97035", "Forecast and alerts for a ZIP code"],
    ["POS:W1AW", "Last known position of a station"],
    ["EMAIL:a@b.org:SUBJ:BODY", "An email (this demo acknowledges it, nothing is sent)"],
    ["MSG:W1AW:ALL SAFE AT SHELTER B", "A message for another station"],
    ["HFAsk:EVAC ROUTE ZONE 12", "A short answer with its source"],
  ];
  const HFASK_EXAMPLE = EXAMPLES[4][0];
  const CPS = 30; // 300 baud, 10 bits per character
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // One dry line per failure, keyed by the ERR code at the start of the reply or by link status.
  const QUIPS = {
    "NO TEMPLATE": "No template. The gateway reads five kinds of line, and the weather is the easy one.",
    "UNKNOWN TEMPLATE": "That template does not exist. There are five, and the weather is the easy one.",
    "CASE": "Capitals matter. The gateway is picky.",
    "BAD ZIP": "A ZIP is five digits. Not four, not six.",
    "BAD CALLSIGN": "That callsign would not survive a licence check.",
    "BAD ADDRESS": "That address goes nowhere, even with the internet up.",
    "MISSING FIELD": "Something is missing. The colons are not decoration.",
    "EXTRA WORDS": "Words before the template cost airtime. I trimmed them.",
    "SEPARATOR": "A colon, not a space. Small ghost, firm opinions.",
    "NO SOURCE": "I found nothing to answer with. Try a topic from the list.",
    "PART97:NO BUSINESS TRAFFIC": "Business traffic stays off the air. Part 97 is strict.",
    "PART97:NO CALLSIGN": "The reply forgot to sign, so I held it back.",
  };
  const LINK_QUIPS = {
    "lost-up": "The band ate your line. Again, slower.",
    "cut-up": "A fade cut you off mid-word. Same line, once more.",
    "lost-down": "Your answer faded on the way back. Ask again.",
    "offline": "The gateway did not answer. Same line again.",
    "error": "The gateway would not take that line. Try one from the list below.",
    "limited": "Too many lines this minute. Wait a minute, then key the same line.",
  };
  const GREETING = "The internet is out and the band is open. Tap the line below, then press Key it.";
  const HOW_TAP = "Tap it to load it, then press Key it.";
  const HOW_LOADED = "Loaded. Press Key it.";

  const $ = (id) => document.getElementById(id);
  const screen = $("screen"), input = $("line"), form = $("form");
  const bytesEl = $("bytes"), budgetEl = $("budget"), airEl = $("air"), stateEl = $("state"), meterEl = $("meter");
  const readEl = document.querySelector(".read");
  const muteBtn = $("mute");
  const keyBtn = form.querySelector(".key"), wf = $("waterfall");
  const guide = $("guide"), ghostEl = $("ghost"), quipEl = $("quip"), nextBtn = $("next"), howEl = $("how");
  const announceEl = $("announce"), carrierLabel = $("ghcarrier");
  const needle = $("needle"), scaleEl = $("scale");

  let nextLine = null;
  let busy = false;
  let muted = true; // sound is opt-in: nothing plays until the operator turns tones on
  let airMs = 0;
  let ctx = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const utf8 = new TextEncoder();

  // Two-tone FSK, Bell 103 originate pair. Started on the first user gesture.
  function audio() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function tone(ch) {
    const hz = (ch.charCodeAt(0) & 1) ? 1270 : 1070; // mark / space
    ping(hz);
    const c = audio();
    if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.value = hz;
    g.gain.value = 0.04;
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 1 / CPS * 0.9);
  }

  // Panadapter: each frame scrolls down one row. 970 to 1370 Hz maps to the full width, so 1070 sits at 25% and 1270 at 75%.
  // A failure sends the ghost's trace across the band: a bright teal streak with a fainter echo behind it.
  const wctx = wf.getContext("2d");
  const GHOST_MS = 2400;
  const peak = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  let hot = null, hotUntil = 0, ghostAt = null;
  function ping(hz) { hot = hz; hotUntil = performance.now() + 2000 / CPS; }
  // Where the trace is, as a share of the band, and how strong, at ms into its drift.
  const traceAt = (ms) => 0.18 + 0.6 * (ms / GHOST_MS) + 0.025 * Math.sin(ms / 140);
  const traceGain = (ms) => Math.sqrt(Math.sin(Math.PI * ms / GHOST_MS));
  function wfRow(ghostMs = null) {
    const w = wf.width;
    wctx.drawImage(wf, 0, 0, w, wf.height - 2, 0, 2, w, wf.height - 2);
    const row = wctx.createImageData(w, 2);
    const live = hot && performance.now() < hotUntil;
    const cx = hot === 1270 ? w * 0.75 : w * 0.25;
    const g = ghostMs === null ? 0 : traceGain(ghostMs), gx = traceAt(ghostMs ?? 0) * w;
    for (let x = 0; x < w; x++) {
      let v = Math.random() ** 2 * 0.16;
      if (live) v += Math.exp(-(((x - cx) / 10) ** 2)) * 1.1;
      v = Math.min(v, 1);
      const gv = g * (peak(x, gx, 7) + 0.4 * peak(x, gx - 34, 9));
      const r = Math.round(9 + 246 * v ** 1.4 + 120 * gv);
      const gr = Math.round(8 + 190 * v ** 1.1 + 235 * gv);
      const b = Math.round(5 + 40 * v ** 2.5 + 215 * gv);
      for (let y = 0; y < 2; y++) {
        const i = (y * w + x) * 4;
        row.data[i] = Math.min(255, r); row.data[i + 1] = Math.min(255, gr); row.data[i + 2] = Math.min(255, b); row.data[i + 3] = 255;
      }
    }
    wctx.putImageData(row, 0, 0);
  }
  function tick() {
    const ms = ghostAt === null ? null : performance.now() - ghostAt;
    if (ms !== null && ms > GHOST_MS) { ghostAt = null; carrierLabel.classList.remove("on"); }
    else if (ms !== null) { carrierLabel.style.left = traceAt(ms) * 100 + "%"; }
    wfRow(ghostAt === null ? null : ms);
  }
  // Under reduced motion nothing scrolls. A failure repaints the band once with the whole trace across it.
  function paintStill(withTrace) {
    wctx.fillStyle = "#090a07"; wctx.fillRect(0, 0, wf.width, wf.height);
    const rows = wf.height / 2;
    for (let i = 0; i < rows; i++) wfRow(withTrace ? (i / rows) * GHOST_MS : null);
  }
  function sendTrace() {
    if (reduced) {
      paintStill(true);
      carrierLabel.style.left = traceAt(GHOST_MS) * 100 + "%";
      carrierLabel.classList.add("on");
    } else {
      ghostAt = performance.now();
      carrierLabel.classList.add("on");
    }
  }
  paintStill(false);
  if (!reduced) setInterval(tick, 1000 / CPS);

  // S-meter: an arc of +/-52 degrees, scaled to the byte budget, with the last tenth in red.
  const SVGNS = "http://www.w3.org/2000/svg", CX = 120, CY = 134, R = 92, SPAN = 52;
  const pt = (r, deg) => [CX + r * Math.sin(deg * Math.PI / 180), CY - r * Math.cos(deg * Math.PI / 180)];
  const at = (f) => -SPAN + 2 * SPAN * f;
  function svg(tag, attrs, text) {
    const el = document.createElementNS(SVGNS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function arc(r, f0, f1, cls) {
    const [x0, y0] = pt(r, at(f0)), [x1, y1] = pt(r, at(f1));
    return svg("path", { class: cls, d: `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}` });
  }
  function buildScale(cap) {
    scaleEl.replaceChildren(arc(R, 0, 1, "arc"), arc(R - 2, 0.9, 1, "zone"));
    for (let i = 0; i <= 16; i++) {
      const major = i % 4 === 0, f = i / 16;
      const [x0, y0] = pt(R - (major ? 14 : 8), at(f)), [x1, y1] = pt(R, at(f));
      scaleEl.appendChild(svg("line", { class: major ? "tick major" : "tick", x1: x0, y1: y0, x2: x1, y2: y1 }));
      if (major) {
        const [tx, ty] = pt(R + 17, at(f));
        scaleEl.appendChild(svg("text", { class: "num", x: tx, y: ty + 4 }, String(Math.round(cap * f))));
      }
    }
  }
  let cap = Number(budgetEl.textContent) || 256;
  buildScale(cap);
  function setNeedle(n, slow) {
    needle.classList.toggle("slow", !!slow);
    needle.style.transform = `rotate(${at(Math.min(1, n / cap))}deg)`;
  }
  function setBudget(n) {
    if (n === cap) return;
    cap = n;
    budgetEl.textContent = String(n);
    meterEl.setAttribute("aria-valuemax", String(n));
    buildScale(n);
  }
  function setBytes(n) {
    bytesEl.textContent = String(n);
    readEl.classList.toggle("near", n / cap > 0.9);
    meterEl.setAttribute("aria-valuenow", String(n));
    setNeedle(n);
  }
  function setAir(ms) { airEl.textContent = (ms / 1000).toFixed(1); }

  function lamps(on = {}) {
    document.querySelectorAll(".lamps li").forEach((li) => li.classList.toggle("on", !!on[li.dataset.lamp]));
  }

  function addLine(cls, text) {
    const p = document.createElement("p");
    p.className = "ln " + cls;
    p.textContent = text;
    screen.appendChild(p);
    screen.scrollTop = screen.scrollHeight;
    return p;
  }

  // Types text onto the log at 30 characters a second, keying a tone per character unless the line is never sent.
  async function crawl(el, text, dest, onChar) {
    if (reduced) { el.textContent = text; screen.scrollTop = screen.scrollHeight; return; }
    el.textContent = "";
    let bytes = 0;
    for (const ch of text) {
      el.textContent += ch;
      if (dest !== "quiet") tone(ch);
      if (onChar) onChar(bytes += utf8.encode(ch).length);
      screen.scrollTop = screen.scrollHeight;
      await sleep(1000 / CPS);
    }
  }

  // One readout for the link: what it is doing now, then how the last exchange ended.
  function setState(text, cls = "") {
    stateEl.textContent = text;
    stateEl.className = "state " + cls;
  }

  // The ghost sits above the prompt, outside the log, so it never covers a line.
  function showGuide(quip, line, scared) {
    quipEl.textContent = quip;
    ghostEl.classList.remove("scared");
    if (scared) { void ghostEl.getBoundingClientRect(); ghostEl.classList.add("scared"); }
    nextBtn.parentElement.hidden = !line;
    delete input.dataset.filled;
    nextBtn.textContent = line || "";
    howEl.textContent = HOW_TAP;
    guide.hidden = false;
    if (scared) sendTrace();
  }
  function hideGuide() {
    guide.hidden = true;
    if (reduced) carrierLabel.classList.remove("on");
  }

  // why: a log line for failures where no reply arrived to explain itself. Null when the reply is the error.
  function showGhost(why, line, quip) {
    if (why) addLine("why", why);
    nextLine = line || null;
    showGuide(quip, line, true);
    announceEl.textContent = [why, quip, line ? "Next line to key: " + line : ""].filter(Boolean).join(" ");
  }

  function quipFor(reply) {
    const body = reply.replace(/^ERR:/, "");
    const code = Object.keys(QUIPS).find((k) => body.startsWith(k));
    return code ? QUIPS[code] : "That did not work. Use one of the templates below.";
  }

  async function key(line) {
    line = line.trim();
    if (!line || busy) return;
    busy = true; nextLine = null; airMs = 0; setAir(0); setBytes(0);
    needle.classList.add("slow");
    input.value = ""; input.disabled = true; keyBtn.disabled = true; keyBtn.classList.remove("ready");
    hideGuide(); announceEl.textContent = "";
    audio();
    lamps({ tx: true });
    setState("Keying", "live");
    const tx = addLine("tx", "");
    let data, fail = "";
    try {
      const res = await fetch("/api/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ line }),
      });
      data = await res.json().catch(() => ({}));
      if (res.status === 429) fail = "limited";
      else if (!res.ok) fail = data.error || "HTTP " + res.status;
      else if (!data.status) fail = "offline";
    } catch {
      fail = "offline";
    }
    if (fail) {
      tx.classList.add("unsent");
      await crawl(tx, line, "quiet");
      lamps({ lost: true });
      if (fail === "limited") {
        setState("Refused", "bad");
        showGhost("Not sent. " + (data.error || "The gateway is taking no more lines this minute."), line, LINK_QUIPS.limited);
      } else if (fail === "offline") {
        setState("Gateway offline", "bad");
        showGhost("Not sent. No connection to the gateway.", line, LINK_QUIPS.offline);
      } else {
        setState("Refused", "bad");
        showGhost("Not sent. The gateway returned an error: " + fail + ".", null, LINK_QUIPS.error);
      }
      return done();
    }

    const sent = data.status === "cut-up" ? line.slice(0, data.up.bytes) : line;
    await crawl(tx, sent);
    airMs = data.up.ms; setAir(airMs);

    if (data.status === "lost-up") {
      lamps({ lost: true });
      setState("Lost going up", "bad");
      showGhost("Your line was lost on the way up. It never reached the gateway.", data.nextLine, LINK_QUIPS["lost-up"]);
      return done();
    }
    if (data.status === "cut-up") {
      lamps({ fade: true });
      setState("Cut by a fade", "warn");
      showGhost("A fade cut your line mid-send. It never reached the gateway.", data.nextLine, LINK_QUIPS["cut-up"]);
      return done();
    }

    lamps();
    setState("Awaiting reply", "live");
    await (reduced ? 0 : sleep(600));
    setState("Receiving", "live");
    lamps({ rx: true });
    if (data.budget) setBudget(data.budget);
    needle.classList.remove("slow");
    if (data.reply) {
      const rx = addLine(data.ghost ? "rx err" : "rx", "");
      await crawl(rx, data.reply, "", (n) => { bytesEl.textContent = String(n); setNeedle(n); });
    }
    airMs += data.down.ms; setAir(airMs);
    setBytes(data.down.bytes);
    lamps();

    if (data.status === "lost-down") {
      lamps(data.reply ? { fade: true } : { lost: true });
      setState(data.reply ? "Reply faded" : "Reply lost", data.reply ? "warn" : "bad");
      showGhost("The reply faded out on the way down.", data.nextLine, LINK_QUIPS["lost-down"]);
    } else if (data.ghost) {
      setState("Not accepted", "warn");
      const retry = data.nextLine && data.nextLine !== line ? data.nextLine : data.reply.startsWith("ERR:NO SOURCE") && line !== HFASK_EXAMPLE ? HFASK_EXAMPLE : data.nextLine;
      showGhost(null, retry, quipFor(data.reply));
    } else {
      setState("Reply received", "good");
      announceEl.textContent = "Reply: " + data.reply;
    }
    done();
  }

  // On touch screens, focusing would open the keyboard over the reply that just arrived.
  const canHover = matchMedia("(hover: hover)").matches;
  function done() {
    busy = false; input.disabled = false; keyBtn.disabled = false;
    keyBtn.classList.toggle("ready", !!input.value.trim());
    if (canHover) input.focus({ preventScroll: true });
  }

  function fill(text, fromGhost) {
    input.value = text;
    input.focus();
    keyBtn.classList.toggle("ready", !!text.trim());
    if (fromGhost) howEl.textContent = HOW_LOADED;
  }
  nextBtn.addEventListener("click", () => { audio(); if (nextLine) fill(nextLine, true); });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!input.value.trim() && nextLine) return fill(nextLine, true);
    key(input.value);
  });
  input.addEventListener("input", () => keyBtn.classList.toggle("ready", !!input.value.trim()));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey && nextLine && !input.value && input.dataset.filled !== nextLine) { input.dataset.filled = nextLine; e.preventDefault(); fill(nextLine, true); }
    if (!input.value && /^[1-5]$/.test(e.key)) { e.preventDefault(); fill(EXAMPLES[Number(e.key) - 1][0]); }
  });
  document.querySelector(".set").addEventListener("click", (e) => {
    if (e.target.closest("button,a")) return;
    input.focus();
  });
  // The page's "Key a line" link scrolls to the rig by its anchor; this puts the cursor in the field once it is there.
  document.querySelectorAll("[data-key-link]").forEach((a) => a.addEventListener("click", () => {
    if (canHover) setTimeout(() => input.focus({ preventScroll: true }), 400);
  }));

  const list = $("examples");
  EXAMPLES.forEach(([ex, what], i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    const n = document.createElement("kbd"); n.textContent = String(i + 1);
    const c = document.createElement("code"); c.textContent = ex;
    const d = document.createElement("small"); d.textContent = what;
    b.append(n, c, d);
    b.addEventListener("click", () => { audio(); fill(ex); });
    li.appendChild(b);
    list.appendChild(li);
  });

  // Sound is opt-in: turning tones on asks first, turning them off does not.
  const consent = $("consent");
  function setTones(on) {
    muted = !on;
    muteBtn.setAttribute("aria-pressed", String(on));
    $("tonestate").textContent = on ? "on" : "off";
    if (on) audio();
  }
  muteBtn.addEventListener("click", () => {
    if (!muted) return setTones(false);
    consent.returnValue = "";
    consent.showModal();
  });
  consent.addEventListener("close", () => {
    if (consent.returnValue === "yes") setTones(true);
    muteBtn.focus();
  });

  // Power-on self-test: the needle sweeps the scale once and the lamps flash in turn.
  async function selfTest() {
    if (reduced) return;
    setNeedle(cap, true);
    for (const l of ["tx", "rx", "fade", "lost"]) { lamps({ [l]: true }); await sleep(140); }
    lamps();
    setNeedle(0, true);
  }

  addLine("why", "Standing by on 7.070 MHz. Nothing keyed yet.");
  setNeedle(0);
  nextLine = EXAMPLES[0][0];
  showGuide(GREETING, nextLine, false);
  // The rig sits below the fold on the landing page, so the self-test runs when it scrolls into view.
  new IntersectionObserver((entries, obs) => {
    if (entries.some((en) => en.isIntersecting)) { obs.disconnect(); selfTest(); }
  }, { threshold: 0.35 }).observe(document.querySelector(".set"));
})();
