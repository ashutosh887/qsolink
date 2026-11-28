// Browser side of the key-it-yourself page: keys a line, crawls the reply at 300 baud, plays modem tones.
"use strict";
(() => {
  const EXAMPLES = ["WX:97035", "POS:W1AW", "EMAIL:a@b.org:SUBJ:BODY", "MSG:W1AW:HELLO", "HFAsk:EVAC ROUTE ZONE 12"];
  const CPS = 30; // 300 baud, 10 bits per character
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // One dry line per failure, keyed by the ERR code at the start of the reply or by link status.
  const QUIPS = {
    "NO TEMPLATE": "No template. The gateway reads five kinds of line, and the weather is the easy one.",
    "UNKNOWN TEMPLATE": "I know five words. That was not one of them.",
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
  };
  const GREETING = "The internet is out. Tap this line, then press Key it.";
  const seen = (() => { try { return localStorage.getItem("qsolink-seen") === "1"; } catch { return false; } })();

  const $ = (id) => document.getElementById(id);
  const screen = $("screen"), input = $("line"), form = $("form");
  const bytesEl = $("bytes"), budgetEl = $("budget"), airEl = $("air"), stateEl = $("state");
  const muteBtn = $("mute");
  const keyBtn = form.querySelector(".key"), fillEl = $("fill"), wf = $("waterfall");
  const guide = $("guide"), ghostEl = $("ghost"), quipEl = $("quip"), nextBtn = $("next"), howEl = $("how");
  const linkEl = $("link"), announceEl = $("announce");

  let nextLine = null;
  let busy = false;
  let muted = false;
  let airMs = 0;
  let ctx = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

  // Waterfall: each frame scrolls down one row; the keyed tone lights its column.
  const wctx = wf.getContext("2d");
  let hot = null, hotUntil = 0;
  function ping(hz) { hot = hz; hotUntil = performance.now() + 2000 / CPS; }
  function wfRow() {
    const w = wf.width;
    wctx.drawImage(wf, 0, 0, w, wf.height - 2, 0, 2, w, wf.height - 2);
    const row = wctx.createImageData(w, 2);
    const live = hot && performance.now() < hotUntil;
    const cx = hot === 1270 ? w * 0.75 : w * 0.25;
    for (let x = 0; x < w; x++) {
      let v = Math.random() * 0.12;
      if (live) v += Math.exp(-(((x - cx) / 12) ** 2)) * 1.1;
      v = Math.min(v, 1);
      const r = Math.round(240 * v), g = Math.round(176 * v ** 1.2 + 40 * v), b = Math.round(64 * v + 30 * (1 - v));
      for (let y = 0; y < 2; y++) {
        const i = (y * w + x) * 4;
        row.data[i] = r; row.data[i + 1] = g; row.data[i + 2] = b; row.data[i + 3] = 255;
      }
    }
    wctx.putImageData(row, 0, 0);
  }
  
  wctx.fillStyle = "#05090b"; wctx.fillRect(0, 0, wf.width, wf.height);
  for (let i = 0; i < wf.height / 2; i++) wfRow();
  if (!reduced) setInterval(wfRow, 1000 / CPS);

  function addLine(cls, text) {
    const p = document.createElement("p");
    p.className = "ln " + cls;
    p.textContent = text;
    screen.appendChild(p);
    screen.scrollTop = screen.scrollHeight;
    return p;
  }

  async function crawl(el, text, dest) {
    if (reduced) { el.textContent = text; return; }
    el.textContent = "";
    for (const ch of text) {
      el.textContent += ch;
      if (dest !== "quiet") tone(ch);
      screen.scrollTop = screen.scrollHeight;
      await sleep(1000 / CPS);
    }
  }

  function setState(s) {
    stateEl.textContent = s;
    stateEl.classList.toggle("live", s === "Keying" || s === "Receiving" || s === "Waiting");
  }
  function setBytes(n) {
    bytesEl.textContent = String(n);
    const cap = Number(budgetEl.textContent) || 256;
    fillEl.style.width = Math.min(100, (n / cap) * 100) + "%";
    fillEl.classList.toggle("near", n / cap > 0.9);
  }
  function setAir(ms) { airEl.textContent = (ms / 1000).toFixed(1); }

  function setLink(text, cls) {
    linkEl.textContent = text;
    linkEl.className = "link " + cls;
  }

  // The ghost sits above the prompt, outside the log, so it never covers a line.
  function showGuide(quip, line, scared) {
    quipEl.textContent = quip;
    ghostEl.classList.toggle("scared", scared);
    nextBtn.hidden = !line;
    howEl.hidden = !line;
    nextBtn.textContent = line || "";
    guide.hidden = false;
  }
  function hideGuide() { guide.hidden = true; }

  function showGhost(why, line, quip) {
    addLine("why lost", why);
    if (line) {
      const p = addLine("", "");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "next";
      b.tabIndex = -1;
      b.textContent = line;
      b.addEventListener("click", () => fill(line));
      p.appendChild(b);
    }
    nextLine = line || null;
    showGuide(quip, line, true);
    announceEl.textContent = [why, quip, line ? "Next line to key: " + line : ""].join(" ");
    setState(line ? "Key the next line" : "Idle");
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
    input.value = ""; input.disabled = true; keyBtn.disabled = true;
    hideGuide(); announceEl.textContent = "";
    audio();
    setState("Keying");
    const tx = addLine("tx", "");
    let data;
    try {
      const res = await fetch("/api/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ line }),
      });
      data = await res.json();
      if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
    } catch (e) {
      await crawl(tx, line, "quiet");
      setLink("lost", "bad");
      showGhost("The gateway did not answer: " + e.message + ".", line, LINK_QUIPS.offline);
      return done();
    }

    const sent = data.status === "cut-up" ? line.slice(0, data.up.bytes) : line;
    await crawl(tx, sent);
    airMs = data.up.ms; setAir(airMs);

    if (data.status === "lost-up") {
      setLink("lost", "bad");
      showGhost("Your line was lost on the way up. No gateway call was made.", data.nextLine, LINK_QUIPS["lost-up"]);
      return done();
    }
    if (data.status === "cut-up") {
      setLink("faded", "warn");
      showGhost("A fade cut your line mid-send. No gateway call was made.", data.nextLine, LINK_QUIPS["cut-up"]);
      return done();
    }

    setState("Waiting");
    await (reduced ? 0 : sleep(600));
    setState("Receiving");
    const rx = addLine("rx", "");
    await crawl(rx, data.reply);
    airMs += data.down.ms; setAir(airMs);
    if (data.budget) budgetEl.textContent = String(data.budget);
    setBytes(data.down.bytes);

    if (data.status === "lost-down") {
      setLink(data.reply ? "faded" : "lost", data.reply ? "warn" : "bad");
      showGhost("The reply faded out on the way down. Key the same line again.", data.nextLine, LINK_QUIPS["lost-down"]);
    } else if (data.ghost) {
      setLink("delivered", "good");
      showGhost("The gateway could not use that line." + (data.nextLine ? " Key this instead:" : ""), data.nextLine, quipFor(data.reply));
    } else {
      setLink("delivered", "good");
      announceEl.textContent = "Reply: " + data.reply;
      setState("Done");
    }
    done();
  }

  function done() {
    busy = false; input.disabled = false; keyBtn.disabled = false; input.focus();
    if (!nextLine && stateEl.textContent !== "Done") setState("Idle");
  }

  function fill(text) { input.value = text; input.focus(); }
  nextBtn.addEventListener("click", () => { if (nextLine) fill(nextLine); });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!input.value.trim() && nextLine) return fill(nextLine);
    key(input.value);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && nextLine && !input.value) { e.preventDefault(); fill(nextLine); }
    if (!input.value && /^[1-5]$/.test(e.key)) { e.preventDefault(); fill(EXAMPLES[Number(e.key) - 1]); }
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("button,a")) return;
    input.focus();
  });

  const list = $("examples");
  EXAMPLES.forEach((ex, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    const n = document.createElement("span"); n.textContent = String(i + 1); b.append(n, ex);
    b.addEventListener("click", () => { audio(); fill(ex); });
    li.appendChild(b);
    list.appendChild(li);
  });

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.textContent = muted ? "Tones off" : "Tones on";
    if (!muted) audio();
  });

  addLine("why", "Key one line using a template below. The reply has to fit the byte budget.");
  if (!seen) {
    nextLine = EXAMPLES[0];
    showGuide(GREETING, nextLine, false);
    try { localStorage.setItem("qsolink-seen", "1"); } catch { /* private mode: greet again next time */ }
  }
  input.focus();
})();
