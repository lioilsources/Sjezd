# ROADMAP — Sjezd

Zimní sjezdová hra z pohledu jezdce (sjezd, boby, skeleton, saně): TypeScript + Babylon.js + Vite, GitHub Pages, deterministické jádro s refsim.

Rozdíl mezi plánem a skutečným stavem k **31. 12. 2026**, ověřeno proti hlavní větvi repa. Co z repa ověřit nejde, je označené „neověřeno“.

## Stav

- Stav: aktivní (M0–M6 hotové)
- Poslední commit 2026-12-30

## Zbývá

- [ ] M7 Žebříček: Go server, klient, ověření záznamů `npm run verify` (L, todo) (`PROGRESS.md` M7-1, `plans/SJEZD_PLAN.md` M7)
- [ ] M8 Ven: PWA a ladění (M, todo); ikona a stránka na olin.now jsou hotové (`PROGRESS.md` M8-1)
- [ ] Čeká na Olina: 60 fps na desktopu, 10 jízd v šedé, bob/skeleton/saně, náklon na telefonu na výšku, snímky vs. reference, rozpočty a vzhled M5-A1 (6 položek v `PROGRESS.md` „Čeká na Ol1na“)
- [ ] Dodat vybrané textury z ComfyUI na SPARKu; dosud procedurální náhrady (`npm run textures`, plán kap. 19)
- [ ] Otevřené otázky a výchozí volby (`plans/SJEZD_PLAN.md` kap. 20)
- [ ] Pass: `sjezd` je v katalogu Passu bez `pass_since` (`Pass/catalog/apps.json`)

## Údržba

Po milníku odškrtni hotové, doplň nové a oprav datum. Podrobnosti patří do plánů, tady je jen výtah.
