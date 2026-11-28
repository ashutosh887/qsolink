// Browser side of the key-it-yourself page: keys a line, crawls the reply at 300 baud, plays modem tones.
"use strict";
(() => {
  const EXAMPLES = ["WX:97035", "POS:W1AW", "EMAIL:a@b.org:SUBJ:BODY", "MSG:W1AW:HELLO", "HFAsk:EVAC ROUTE ZONE 12"];
  const CPS = 30; // 300 baud, 10 bits per character
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (id) => document.getElementById(id);
  const screen = $("screen"), input = $("line"), form = $("form");
  const bytesEl = $("bytes"), budgetEl = $("budget"), airEl = $("air"), stateEl = $("state");
  const muteBtn = $("mute");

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
    const c = audio();
    if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.value = (ch.charCodeAt(0) & 1) ? 1270 : 1070; // mark / space
    g.gain.value = 0.04;
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 1 / CPS * 0.9);
  }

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

  function setState(s) { stateEl.textContent = s; }
  function setAir(ms) { airEl.textContent = (ms / 1000).toFixed(1); }

  function showGhost(why, line) {
    addLine("why", why);
    const p = addLine("", "");
    const b = document.createElement("span");
    b.className = "next";
    b.textContent = line;
    p.appendChild(b);
    nextLine = line;
    setState("TAB = KEY THIS LINE");
  }

  async function key(line) {
    line = line.trim();
    if (!line || busy) return;
    busy = true; nextLine = null; airMs = 0; setAir(0); bytesEl.textContent = "0";
    input.value = ""; input.disabled = true;
    audio();
    setState("KEYING");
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
      showGhost("The gateway did not answer: " + e.message + ". Key the same line again.", line);
      return done();
    }

    const sent = data.status === "cut-up" ? line.slice(0, data.up.bytes) : line;
    await crawl(tx, sent);
    airMs = data.up.ms; setAir(airMs);

    if (data.status === "lost-up") {
      showGhost("Your line was lost on the way up. No gateway call was made.", data.nextLine);
      return done();
    }
    if (data.status === "cut-up") {
      showGhost("A fade cut your line mid-send. No gateway call was made.", data.nextLine);
      return done();
    }

    setState("WAITING");
    await (reduced ? 0 : sleep(600));
    setState("RECEIVING");
    const rx = addLine("rx", "");
    await crawl(rx, data.reply);
    airMs += data.down.ms; setAir(airMs);
    bytesEl.textContent = String(data.down.bytes);
    if (data.budget) budgetEl.textContent = String(data.budget);

    if (data.status === "lost-down") {
      showGhost("The reply faded out on the way down. Key the same line again.", data.nextLine);
    } else if (data.ghost && data.nextLine) {
      showGhost("The gateway could not use that line. Key this instead:", data.nextLine);
    } else {
      setState("DONE");
    }
    done();
  }

  function done() {
    busy = false; input.disabled = false; input.focus();
    if (!nextLine && stateEl.textContent !== "DONE") setState("IDLE");
  }

  function fill(text) { input.value = text; input.focus(); }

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
    b.textContent = (i + 1) + " " + ex;
    b.addEventListener("click", () => { audio(); fill(ex); });
    li.appendChild(b);
    list.appendChild(li);
  });

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.textContent = muted ? "TONES: OFF" : "TONES: ON";
    if (!muted) audio();
  });

  addLine("why", "Key one line using a template below. The reply must fit the byte budget.");
  input.focus();
})();
