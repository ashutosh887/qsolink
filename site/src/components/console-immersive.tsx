// Full-screen state for the console: Fullscreen API with a fixed-overlay fallback, Esc to exit, scroll lock and keyboard-aware height.
import { useCallback, useEffect, useRef, useState } from "react";

export function useImmersive() {
  const [full, setFull] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const viaApi = useRef(false);

  const enter = useCallback(() => {
    setFull(true);
    // The whole document goes full screen so dialogs, which portal to the body, stay visible. Browsers without the API keep the overlay alone.
    const root = document.documentElement;
    if (root.requestFullscreen) {
      viaApi.current = true;
      root.requestFullscreen().catch(() => { viaApi.current = false; });
    }
  }, []);

  const exit = useCallback(() => {
    setFull(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);

  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      // A dialog on top (the sound prompt) takes the first Esc.
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) exit();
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
    .filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.offsetParent !== null);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  const at = document.activeElement;
  // The browser moves focus between items; only the two edges wrap.
  if (e.shiftKey && (at === first || !root.contains(at))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (at === last || !root.contains(at))) { e.preventDefault(); first.focus(); }
}
