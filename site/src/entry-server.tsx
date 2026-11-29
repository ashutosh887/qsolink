// Server entry: renders one page to an HTML string for build-time prerendering.
import { StrictMode, type ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { App } from "@/App";
import { pageFor } from "@/pages";
import { HomePage } from "@/pages/home";
import { DemoPage } from "@/pages/demo";
import { HowPage } from "@/pages/how";
import { ResultsPage } from "@/pages/results";
import { KiroPage } from "@/pages/kiro";
import { CrewPage } from "@/pages/crew";
export { PAGES, FAQ_ITEMS } from "@/pages";

const VIEWS: Record<string, ComponentType> = { "/": HomePage, "/demo": DemoPage, "/how": HowPage, "/results": ResultsPage, "/kiro": KiroPage, "/crew": CrewPage };

export function render(path: string): string {
  const page = pageFor(path);
  return renderToString(<StrictMode><App page={page} View={VIEWS[page.path] ?? HomePage} /></StrictMode>);
}
