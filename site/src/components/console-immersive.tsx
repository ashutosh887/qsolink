// Full-screen state for the console: Fullscreen API with a fixed-overlay fallback, Esc to exit, scroll lock and keyboard-aware height.
import { useCallback, useEffect, useRef, useState } from "react";

export function useImmersive() {
  const [full, setFull] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const viaApi = useRef(false);
  const entering = useRef<Promise<void> | null>(null);

  const enter = useCallback(() => {
    setFull(true);
    // The whole document goes full screen so dialogs, which portal to the body, stay visible. Browsers without the API keep the overlay alone.
    const root = document.documentElement;
    if (root.requestFullscreen) {
      viaApi.current = true;
      entering.current = root.requestFullscreen().catch(() => { viaApi.current = false; });
    }
  }, []);

  // Wait for a request still in flight, so leaving at once cannot leave the browser stuck in full screen with no overlay.
  const exit = useCallback(() => {
    setFull(false);
    viaApi.current = false;
    const pending = entering.current;
    entering.current = null;
    void (async () => {
      await pending;
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    })();
  }, []);

  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      // A dialog on top (the sound prompt) takes the first Esc.
      if (e.key === "Escape" && !document.querySelector('[role="dialog"][data-state="open"]')) exit();
    };
    const onFs = () => { if (viaApi.current && !document.fullscreenElement) { viaApi.current = false; setFull(false); } };
    const vv = window.visualViewport;
    const onVv = () => setHeight(vv ? Math.round(vv.height) : null);
    onVv();
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    vv?.addEventListener("resize", onVv);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
      vv?.removeEventListener("resize", onVv);
      setHeight(null);
    };
  }, [full, exit]);

  return { full, height, enter, exit };
}

// Tab cycles inside the overlay instead of leaving it.
export function trapTab(e: { key: string; shiftKey: boolean; preventDefault(): void }, root: HTMLElement | null) {
  if (e.key !== "Tab" || !root) return;
  const items = [...root.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [tabindex]")]
    .filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  const at = document.activeElement;
  // The browser moves focus between items; only the two edges wrap.
  if (e.shiftKey && (at === first || !root.contains(at))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (at === last || !root.contains(at))) { e.preventDefault(); first.focus(); }
}

// While the overlay is up, everything outside it is inert, so assistive tech and Tab stay inside. Elements added later (dialogs, popovers) are not touched.
export function useInertBackground(root: { current: HTMLElement | null }, on: boolean) {
  useEffect(() => {
    const el = root.current;
    if (!on || !el) return;
    const marked: HTMLElement[] = [];
    for (let node: HTMLElement | null = el; node && node !== document.documentElement; node = node.parentElement) {
      for (const sib of node.parentElement?.children ?? []) {
        if (sib !== node && sib instanceof HTMLElement && !sib.inert && sib.tagName !== "SCRIPT") { sib.inert = true; marked.push(sib); }
      }
    }
    return () => { for (const m of marked) m.inert = false; };
  }, [root, on]);
}
