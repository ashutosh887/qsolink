// Scroll reveal and count-up for the home sections. Content is plain in the prerendered HTML; elements below the fold are armed after hydration only.
import { createElement, useLayoutEffect, useRef, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import "@/styles/motion.css";

const canMove = () =>
  typeof window !== "undefined" && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Elements already in view, or scrolled past, are left alone so nothing flashes.
const belowFold = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.92;

let io: IntersectionObserver | undefined;
const callbacks = new Map<Element, () => void>();

function watch(el: Element, cb: () => void) {
  io ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const run = callbacks.get(e.target);
        unwatch(e.target);
        run?.();
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  callbacks.set(el, cb);
  io.observe(el);
}

function unwatch(el: Element) {
  callbacks.delete(el);
  io?.unobserve(el);
}

interface RevealProps {
  as?: ElementType;
  /** Reveal the children one after another instead of the element as a whole. */
  stagger?: boolean | "slow";
  className?: string;
  children: ReactNode;
}

export function Reveal({ as = "div", stagger, className, children }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !canMove() || !belowFold(el)) return;
    const show = () => {
      el.dataset.reveal = "shown";
    };
    const onFocus = () => {
      unwatch(el);
      show();
    };
    el.dataset.reveal = "hidden";
    el.addEventListener("focusin", onFocus, { once: true });
    watch(el, show);
    return () => {
      unwatch(el);
      el.removeEventListener("focusin", onFocus);
    };
  }, []);
  return createElement(as, { ref, className, "data-stagger": stagger === true ? "" : stagger || undefined }, children);
}

// Counts from zero to `value` once it scrolls into view and ends on the exact string. The width is held so nothing around it moves.
export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const m = value.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/);
    if (!el || !m || !canMove() || !belowFold(el)) return;
    const pre = m[1] ?? "", num = m[2] ?? "", post = m[3] ?? "";
    const decimals = num.includes(".") ? (num.split(".")[1] ?? "").length : 0;
    const end = parseFloat(num.replace(/,/g, ""));
    const fmt = (n: number) => pre + n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: num.includes(",") }) + post;
    let raf = 0;
    const restore = () => {
      el.textContent = value;
      el.style.minWidth = "";
    };
    el.style.minWidth = `${el.getBoundingClientRect().width}px`;
    el.textContent = fmt(0);
    watch(el, () => {
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 1400);
        if (p < 1) {
          el.textContent = fmt(end * (1 - Math.pow(1 - p, 3)));
          raf = requestAnimationFrame(tick);
        } else restore();
      };
      raf = requestAnimationFrame(tick);
    });
    return () => {
      unwatch(el);
      cancelAnimationFrame(raf);
      restore();
    };
  }, [value]);
  return <span ref={ref} className={cn("inline-block", className)}>{value}</span>;
}
