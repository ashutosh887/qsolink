// The site: picks the page for a path and wraps it in the shared navigation and footer.
import { TooltipProvider } from "@/components/ui/tooltip";
import { Layout } from "@/components/layout";
import { pageFor } from "@/pages";
import { HomePage } from "@/pages/home";
import { DemoPage } from "@/pages/demo";
import { HowPage } from "@/pages/how";
import { ResultsPage } from "@/pages/results";
import { KiroPage } from "@/pages/kiro";
import { CrewPage } from "@/pages/crew";

const VIEWS: Record<string, () => React.JSX.Element> = {
  "/": HomePage, "/demo": DemoPage, "/how": HowPage, "/results": ResultsPage, "/kiro": KiroPage, "/crew": CrewPage,
};

export function App({ path }: { path: string }) {
  const page = pageFor(path);
  const View = VIEWS[page.path] ?? HomePage;
  return (
    <TooltipProvider delayDuration={300}>
      <Layout page={page}><View /></Layout>
    </TooltipProvider>
  );
}
