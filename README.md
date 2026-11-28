# Battleground

Type two fighters and get a verdict on who wins, plus trading card art for both.
Save the fighters you like to your **BattleDex** and pull them back into later fights.

The app is styled as an 80s/90s arcade cabinet ("Arcade '89").

> **Status: Phase 1.** The front end is complete and runs on **mock APIs**: verdicts and
> card art are generated locally with realistic delays. No API keys are needed. The real
> Claude (verdicts) and OpenAI (images) calls arrive in Phase 2. See `project-build.md`.

## Running it

You need Node.js 20.19+ or 22.12+ (Vite's minimum).

```bash
npm install
npm run dev       # dev server at http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve the production build
```

`npm run check:schema` checks the verdict schema used by the future server function.

## How it works

1. Enter two fighter names (3–20 characters each; a fighter can't fight itself, and names are case-insensitive).
2. Press **Fight!** The verdict and any missing card art are requested at the same time.
3. Both cards are revealed, the winner is highlighted and the judge explains the result.
4. Press **Save to BattleDex** under any fighter you want to keep. Nothing is saved automatically.

Fighters saved in the BattleDex reuse their stored art in later fights; only new fighters get new art.
Open the BattleDex from the button in the header. There you can **Regenerate** a fighter's art or **Delete** them.
Everything is stored in your browser (localStorage). Images are compressed to about 300×420 first.

## Testing the failure cases

In development a **Mock API** button sits in the status bar at the bottom. It opens switches to:

- fail every verdict (shows the **Try again** popup),
- refuse images for every fighter or for named fighters (cards show placeholder art),
- pretend the BattleDex is full (saving shows a "delete some fighters" message).

The same switches can be set from the URL: `?failVerdict`, `?refuse=all`, `?refuse=Goku,10 cows`, `?dexFull`.
The browser console also has `battledex` (storage) and `battleapi` (API layer) helpers.
None of this ships in a production build.

## Project layout

```
src/
  App.jsx            page shell: header, Arena, BattleDex modal, status bar
  components/        UI (Window and pixel icons, Arena, cards, BattleDex, Mock API panel)
  hooks/             useFight (fight state), useBattleDex (live saved fighters)
  api/               the API layer the UI calls; mocks for now
  lib/               storage, image compression, validation, fight flow
  index.css          theme tokens and all styles
api/                 Vercel serverless functions (Phase 2): judge prompt, verdict schema
project-brief.md     product decisions
project-build.md     staged build plan
```

## Accessibility

- Every input has a label; errors are linked to their field and announced.
- The whole app works from the keyboard, with a visible focus ring, and focus is never dropped
  (for example, after saving or deleting a fighter, or when a fight fails).
- Text meets WCAG AA contrast.
- Animations are turned off when the system "reduce motion" setting is on.
