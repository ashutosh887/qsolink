// Visible FAQ list for the home page, built from the same FAQ_ITEMS that prerender writes into the FAQPage JSON-LD.
import { Plus } from "lucide-react";
import { FAQ_ITEMS } from "@/pages";

export function FAQ() {
  return (
    <div className="mt-8 divide-y border-y">
      {FAQ_ITEMS.map((item) => (
        <details key={item.q} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[16px] font-medium transition-colors hover:text-signal marker:hidden [&::-webkit-details-marker]:hidden">
            {item.q}
            <Plus aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-45" />
          </summary>
          <p className="max-w-prose pb-5 text-[15px] leading-relaxed text-muted-foreground">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
