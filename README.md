# Battleground

Type two fighters and get a verdict on who wins, plus trading card art for both.
Save the fighters you like to your **BattleDex** and pull them back into later fights.

The app is styled as an 80s/90s arcade cabinet ("Arcade '89").

> **Status: Phase 2.** Verdicts come from Claude and card art from OpenAI, through Vercel
> serverless functions in `api/`. The original mock APIs are still available for local
> development (`npm run dev:mock`). See `project-build.md`.

## Running it

You need Node.js 20.19+ or 22.12+ (Vite's minimum). Copy `.env.example` to `.env.local` and
fill in `ANTHROPIC_API_KEY` and `OPENAI_API_KEY`.

```bash
npm install
npm run dev       # http://localhost:5173 with the real APIs (Vite runs the api/ functions)
npm run dev:mock  # the same with the mock APIs and the Mock API panel: no keys, no cost
npm run build     # production build in dist/
npm run preview   # serve the production build (static only: no api/ functions)
```

Checks: `npm run check:schema` (verdict schema, offline), `npm run check:limit` (rate limit,
no AI calls), `npm run test:judge` (the Judge test matchups, real API calls) and
`npm run test:image -- "Name"` (image refusal checks, plus real generations saved to `.image-check/`).

**Rate limit:** 1 fight every 3 minutes per IP, enforced on the server (Upstash Redis on Vercel,
in memory during local dev). After each fight the Fight button counts down ("Next fight in 2:41").

Card art is sometimes refused, often for well-known copyrighted characters. Those
fighters get placeholder art and the fight still completes.

## How it works

1. Enter two fighter names (3–20 characters each; a fighter can't fight itself, and names are case-insensitive).
2. Press **Fight!** The verdict and any missing card art are requested at the same time.
3. Both cards are revealed, the winner is highlighted and the judge explains the result.
4. Press **Save to BattleDex** under any fighter you want to keep. Nothing is saved automatically.

Fighters saved in the BattleDex reuse their stored art in later fights; only new fighters get new art.
Open the BattleDex from the button in the header. There you can **Regenerate** a fighter's art or **Delete** them.

**Re-fight:** in the BattleDex, press **Pick** on two saved fighters, then **Fight!** in the Re-fight bar.
The BattleDex closes and the fight runs in the Arena with their saved art, so it's only a verdict call.
The same 3-minute cooldown applies.
Everything is stored in your browser (localStorage). Images are compressed to about 300×420 first.

## Testing the failure cases

With `npm run dev:mock` a **Mock API** button sits in the status bar at the bottom. It opens switches to:

- fail every verdict (shows the **Try again** popup),
- refuse images for every fighter or for named fighters (cards show placeholder art),
- pretend the BattleDex is full (saving shows a "delete some fighters" message).

The same switches can be set from the URL: `?failVerdict`, `?refuse=all`, `?refuse=Goku,10 cows`, `?dexFull`.
Mock fights use a 20-second cooldown so the countdown is quick to test; change it with `?cooldown=5`.
The browser console also has `battledex` (storage) and `battleapi` (API layer) helpers.
None of this ships in a production build.

## Project layout

```
src/
  App.jsx            page shell: header, Arena, BattleDex modal, status bar
  components/        UI (Window and pixel icons, Arena, cards, BattleDex, Mock API panel)
  hooks/             useFight (fight state), useBattleDex (live saved fighters)
  api/               the API layer the UI calls: real.js (/api/*) or mock.js
  lib/               storage, image compression, validation, fight flow
  index.css          theme tokens and all styles
api/                 Vercel serverless functions: verdict.js, image.js (prompts, schema, helpers in _*/)
project-brief.md     product decisions
project-build.md     staged build plan
```

## Accessibility

- Every input has a label; errors are linked to their field and announced.
- The whole app works from the keyboard, with a visible focus ring, and focus is never dropped
  (for example, after saving or deleting a fighter, or when a fight fails).
- Text meets WCAG AA contrast.
- Animations are turned off when the system "reduce motion" setting is on.
