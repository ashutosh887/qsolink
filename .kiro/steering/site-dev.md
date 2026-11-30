---
inclusion: fileMatch
fileMatchPattern: ["site/src/**", "site/index.html"]
---

# Public site: how to change it

`site/` is React with Vite, Tailwind and shadcn/ui, prerendered to `site/dist` and served by `src/server.ts` and Vercel.

- Page copy and the FAQ live in `site/src/pages.ts`. The same facts also appear in `README.md`, `site/public/llms.txt`, `site/public/llms-full.txt` and the JSON-LD in `site/index.html`. Change them together.
- Every number comes from `proof/results.json` or a file in `docs/`. If neither holds it, leave it out.
- The note that the demo link is simulated and nothing transmits on air lives in one place, the info button in the radio room on `/demo` (`site/src/components/demo-info.tsx`). Do not repeat it in the footer, on the home page, in meta descriptions, in the JSON-LD, in the llms files or in the README hero. Two exceptions stay: the one FAQ entry that answers "Does QSOLink transmit on the air?", and the method line on `/results` that says how the numbers were measured. The README `Status` section and `docs/` may state limits once, in plain terms.
- The demo is the radio room on `/demo` only. The home page has a one-line card that opens it.
- Do not name the model provider in prose. Env var names, `src/adaption.ts` and `docs/adaption-runs.md` may keep it.
- Plain sentences, no marketing words, no emoji. Do not mention private planning files.
- Buttons need a pointer cursor and a visible focus ring. Both themes (dark and light) must stay readable at 1440, 1024 and 390 px wide. Keep axe clean at AA.
- Build check: `npm run build:site`.
