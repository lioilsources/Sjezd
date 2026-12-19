# Sjezd

Krátká zimní jízda z pohledu jezdce: sjezd na lyžích po Černé stěně, boby, skeleton a saně v ledovém korytě Kotlina.
Okamžitý restart, duch Trenéra, žebříček (později).

Hrát: https://lioilsources.github.io/Sjezd/ · ladicí panel: `?debug` · jazyk: `?lang=en`

## Ovládání (klávesnice)

| Klávesa | Akce |
|---|---|
| ← / → (A / D) | přenos váhy do strany (náklon do oblouku) |
| ↑ (W) | vajíčko: rychlejší, ale zatočí jen do 0,9 G |
| ↓ (S) | záklon = brzdný smyk |
| mezerník | start, předskok před hranou |
| R | znovu |
| C | klidná kamera |
| M | režim Manuální / Asistovaný |
| 1–4 | sjezd, bob, skeleton, saně |
| Esc | pauza |

V korytě: ← / → řízení. Aero poloha je u bobu a skeletonu ↑, u saní ↓ (lehnout). Držený mezerník u skeletonu
a saní stabilizuje a brzdí. Rozběh je zatím automatický, řízení se zapne po naskočení.

## Ovládání na telefonu

Jen na šířku. S zamčeným otáčením se hra na výšku otočí sama: drž telefon otočený doleva (horní hranou vlevo). Výchozí je ovládání náklonem (na iPhonu ťukni na „Ovládání náklonem“ kvůli povolení).
Před jízdou drž telefon, jak ti sedí, a ťukni: to je kalibrace. Náklon do stran = oblouk, horní okraj od sebe = vajíčko,
k sobě = záklon. Ťuknutí kamkoli = předskok. Dotyk: levý palec páčka, pravý palec předskok. Dvěma prsty 2× = znovu.
V korytě platí totéž: držený prst (u Dotyku pravý palec) stabilizuje skeleton a saně.
Kontrola znamének náklonu: `?gyrotest`.

## Vývoj

```
npm install
npm run dev        # vývojový server
npm test           # vitest: zlaté běhy, determinismus, TrackFrame
npm run golden     # porovnání se zlatými hodnotami refsim
npm run sim -- --discipline bob --scenario bot
npm run plot       # půdorys tratí do run/*.svg
npm run shots      # snímky koryta z headless prohlížeče do run/ (běžící preview na portu 5188)
npm run build
```

Referenční fyzika: `plans/ref/sjezd_refsim.py` (Python 3 bez závislostí), zlaté hodnoty `plans/ref/sjezd_golden.json`.
