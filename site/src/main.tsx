// Entry point: loads only the current page's code, then hydrates the prerendered HTML in #root.
import { StrictMode, type ComponentType } from "react";
import { hydrateRoot } from "react-dom/client";
import { App } from "@/App";
import { pageFor } from "@/pages";
import "@/index.css";

const LOAD: Record<string, () => Promise<ComponentType>> = {
  "/": () => import("@/pages/home").then((m) => m.HomePage),
  "/demo": () => import("@/pages/demo").then((m) => m.DemoPage),
  "/how": () => import("@/pages/how").then((m) => m.HowPage),
  "/results": () => import("@/pages/results").then((m) => m.ResultsPage),
  "/kiro": () => import("@/pages/kiro").then((m) => m.KiroPage),
  "/crew": () => import("@/pages/crew").then((m) => m.CrewPage),
};

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
const page = pageFor(location.pathname);
const View = await (LOAD[page.path] ?? LOAD["/"]!)();
hydrateRoot(root, <StrictMode><App page={page} View={View} /></StrictMode>);
