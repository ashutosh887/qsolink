// The site frame: wraps one page view in the shared navigation and footer.
import type { ComponentType } from "react";
import { Layout } from "@/components/layout";
import type { PageMeta } from "@/pages";

export function App({ page, View }: { page: PageMeta; View: ComponentType }) {
  return (
    <Layout page={page}><View /></Layout>
  );
}
