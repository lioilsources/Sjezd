# Sjezd

Zimní sjezdová hra z pohledu jezdce (sjezd, boby, skeleton, saně). Web: TypeScript + Babylon.js + Vite,
statický build na GitHub Pages. Zadání: `plans/SJEZD_PLAN.md`, postup: `PROGRESS.md` (generovaný).

## Gate (před každým push)

```
npm test && npm run build && npm run golden
```

## Pravidla simulace (`src/sim`)

- `src/sim` nesmí importovat nic mimo `src/sim` a `src/data`. Žádné `Math.random`, `Date.now`, DOM.
- Stav simulace se mění jen ve funkci `step` (`stepSki`, `stepSled`). Jeden krok = `DT` (1/240 s).
- Pořadí operací ve `step` drž podle `plans/ref/sjezd_refsim.py` řádek po řádku.
  Přeskládání výrazů mění zaokrouhlení a rozbije zlaté hodnoty.
- Změna fyziky: nejdřív v refsim, přegeneruj `plans/ref/sjezd_golden.json`
  (`python3 -I plans/ref/sjezd_refsim.py --json > plans/ref/sjezd_golden.json`), pak TS a zvyš `SIM_VERSION`.
- Parametry fyziky (kap. 6, 8) mění jen Ol1n po dogfoodingu. Jediný zdroj: `src/data/disciplines.ts`.

## Ostatní

- Žádné shell skripty. Nástroje jsou npm skripty v `tools/` (TS přes `tsx`). Python jen refsim.
- Žádné texty UI mimo `src/i18n/{cs,en}.json`. `localStorage` vždy v `try/catch`.
- Ladicí panel (`lil-gui`) se načítá líně jen v dev nebo s `?debug`.
- Postup: `plans/progress.yaml` → `npm run progress` přegeneruje `PROGRESS.md`. Hotovo jen s důkazem.
- Headless kontrola obrazu: `npm run smoke` (snímky do `run/`; `CHROME_PATH` pro jiný Chromium).
- Snímky 8 míst každé disciplíny do `docs/shots/` (porovnání s referencemi), start bobu a výsledková karta: `npm run shots`.
  Mesh a fyzika koryta sdílí `troughProfile`.
- Pocit (kamera, části těla, částice, zvuk) ladí `src/data/feel.ts`, obraz (barvy, hustoty, výkon) `src/data/look.ts`;
  simulace na ně nesahá. Tratě se stavějí líně (`import()` při výběru disciplíny).
- Textury z ComfyUI (kap. 19): `npm run textures` přes `sparkctl exec sjezd comfyui …` (Qwen-Image, dlaždice řezem po
  nejmenším rozdílu a lehkým inpaintem), varianty do `run/textures/`. `COMFY_URL` z prostředí (`.env.example`).
- Headless: `?fixedres` (snímky v plném rozlišení), `?scale=2` (smoke testy na pomalém softwarovém rendereru).
- Lidské starty jsou v `src/sim/start.ts` (čtou držená tlačítka, hrany si hledají samy), pravidla bran a oficiální čas
  v `src/sim/race.ts`. Start bota (zlaté běhy, Trenér) jde mimo ně.
- Otevřené otázky a výchozí volby: plán kap. 20. Milníky a STOP body: kap. 17.
