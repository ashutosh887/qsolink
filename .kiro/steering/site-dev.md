---
inclusion: fileMatch
fileMatchPattern: ["site/src/**", "site/index.html"]
---

# Public site: how to change it

`site/` is React with Vite, Tailwind and shadcn/ui, prerendered to `site/dist` and served by `src/server.ts` and Vercel.

- Page copy and the FAQ live in `site/src/pages.ts`. The same facts also appear in `README.md`, `site/public/llms.txt`, `site/public/llms-full.txt` and the JSON-LD in `site/index.html`. Change them together.
- Every number comes from `proof/results.json` or a file in `docs/`. If neither holds it, leave it out.
- The link is simulated and nothing transmits on air. Say so where results are shown.
- Plain sentences, no marketing words, no emoji. Do not mention private planning files.
- Buttons need a pointer cursor and a visible focus ring. Both themes (dark and light) must stay readable at 1440, 1024 and 390 px wide. Keep axe clean at AA.
- Build check: `npm run build:site`.
