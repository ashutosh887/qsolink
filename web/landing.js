// Types the cover exchange once at 30 characters a second and re-types the recorded hook log on request; the page reads complete without it.
"use strict";
(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const CPS = 30;

  // Wraps each character under `root` in a span so it can be revealed in order without moving the layout.
  function prime(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (/^(TABLE|TBODY|TR)$/.test(node.parentNode.tagName)) continue;
      const frag = document.createDocumentFragment();
      for (const ch of node.nodeValue) {
        const s = document.createElement("span");
        s.className = "c";
        s.textContent = ch;
        frag.append(s);
      }
      node.replaceWith(frag);
    }
  }

  async function type(chars, cps) {
    let prev = null;
    for (const c of chars) {
      prev?.classList.remove("cur");
      c.classList.add("on", "cur");
      prev = c;
      await sleep(1000 / cps);
    }
    prev?.classList.remove("cur");
  }

  async function playSlip() {
    const slip = document.getElementById("slip");
    const tx = slip.querySelector(".tx"), rx = slip.querySelector(".rx");
    prime(tx);
    prime(rx);
    const wait = document.createElement("span");
    wait.className = "wait";
    wait.setAttribute("aria-hidden", "true");
    wait.textContent = "the band is quiet";
    rx.append(wait);
    slip.classList.add("typing");
    await sleep(500);
    await type(tx.querySelectorAll(".c"), CPS);
    wait.classList.add("on");
    await sleep(1400);
    wait.remove();
    await type(rx.querySelectorAll(".c"), CPS);
  }

  let replaying = false;
  async function replay(button) {
    if (replaying) return;
    replaying = true;
    const receipt = document.getElementById("receipt");
    const rows = [...receipt.querySelectorAll("tbody tr")];
    if (!receipt.dataset.primed) {
      prime(receipt.querySelector("tbody"));
      receipt.dataset.primed = "1";
    }
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "Replaying the recording";
    receipt.classList.add("typing");
    receipt.querySelectorAll(".c, tr").forEach((el) => el.classList.remove("on", "cur"));
    receipt.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    for (const row of rows) {
      row.classList.add("on");
      if (reduced) {
        row.querySelectorAll(".c").forEach((c) => c.classList.add("on"));
        await sleep(350);
      } else {
        await type(row.querySelectorAll(".c"), 90);
        await sleep(220);
      }
    }
    receipt.classList.remove("typing");
    button.disabled = false;
    button.textContent = label;
    replaying = false;
  }

  if (document.documentElement.classList.contains("anim")) playSlip();
  const button = document.getElementById("replay");
  button.addEventListener("click", () => replay(button));
})();
