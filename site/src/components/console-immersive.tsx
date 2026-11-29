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
  const items = [...root.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), [tabindex='0']")].filter((el) => el.offsetParent !== null);
  if (!items.length) return;
  const at = items.indexOf(document.activeElement as HTMLElement);
  const to = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : (at === items.length - 1 ? 0 : at + 1);
  e.preventDefault();
  items[to]?.focus();
}
