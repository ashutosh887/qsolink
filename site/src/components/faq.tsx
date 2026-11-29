// Visible FAQ list for the home page, built from the same FAQ_ITEMS that prerender writes into the FAQPage JSON-LD.
import { FAQ_ITEMS } from "@/pages";

export function FAQ() {
  return (
    <div className="divide-y border-y">
      {FAQ_ITEMS.map((item) => (
        <details key={item.q} className="group py-4">
          <summary className="cursor-pointer list-none text-base font-medium marker:hidden [&::-webkit-details-marker]:hidden">
            {item.q}
          </summary>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
