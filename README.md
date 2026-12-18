# Sjezd

Krátká zimní jízda z pohledu jezdce: sjezd na lyžích po Černé stěně, boby, skeleton a saně v ledovém korytě Kotlina.
Okamžitý restart, duch Trenéra, žebříček (později).

Hrát: https://lioilsources.github.io/Sjezd/ · ladicí panel: `?debug` · jazyk: `?lang=en`

## Ovládání (klávesnice, M0)

| Klávesa | Akce |
|---|---|
| ← / → (A / D) | přenos váhy do strany (náklon do oblouku) |
| ↑ (W) | vajíčko: rychlejší, ale zatočí jen do 0,9 G |
| ↓ (S) | záklon = brzdný smyk |
| mezerník | start, předskok před hranou |
| R | znovu |
| C | klidná kamera |
| M | režim Manuální / Asistovaný |
| Esc | pauza |

## Vývoj

```
npm install
npm run dev        # vývojový server
npm test           # vitest: zlaté běhy, determinismus, TrackFrame
npm run golden     # porovnání se zlatými hodnotami refsim
npm run sim -- --discipline sjezd --scenario bot
npm run build
```

Referenční fyzika: `plans/ref/sjezd_refsim.py` (Python 3 bez závislostí), zlaté hodnoty `plans/ref/sjezd_golden.json`.
