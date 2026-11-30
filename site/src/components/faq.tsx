// Visible FAQ on the home page, grouped, built from the same FAQ_ITEMS that prerender writes into the FAQPage JSON-LD.
import { Plus } from "lucide-react";
import { Reveal } from "@/components/reveal";
import { FAQ_GROUPS, FAQ_ITEMS } from "@/pages";

export function FAQ() {
  return (
    <div className="mt-10 space-y-10 lg:space-y-14">
      {FAQ_GROUPS.map((group) => (
        <div key={group} className="grid gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
          <h3 className="text-[14px] font-semibold text-foreground/80 lg:pt-5">{group}</h3>
          <Reveal className="divide-y border-y">
            {FAQ_ITEMS.filter((item) => item.group === group).map((item) => (
              <details key={item.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[17px] font-medium transition-colors hover:text-signal marker:hidden [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <Plus aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-45" />
                </summary>
                <p className="max-w-prose pb-5 text-[15px] leading-relaxed text-pretty text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </Reveal>
        </div>
      ))}
    </div>
  );
}
