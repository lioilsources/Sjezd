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
| mezerník | start (v menu a před jízdou), akce při startu, předskok před hranou |
| R / Enter | znovu |
| C | klidná kamera |
| M | režim Manuální / Asistovaný |
| 1–4 | sjezd, bob, skeleton, saně |
| Esc | pauza za jízdy, jinak menu |

V korytě: ← / → řízení. Aero poloha je u bobu a skeletonu ↑, u saní ↓ (lehnout). Držený mezerník u skeletonu
a saní stabilizuje a brzdí.

**Starty** (po odpočtu 3 – 2 – 1):

- Sjezd: mezerník = vyjetí z branky (čas běží), pak 4 odpichy střídavě ← → v rozestupu 0,35–0,6 s.
- Bob a skeleton: rozběh střídavě ← → v rytmu kroků (zrychluje se), v zóně naskočení mezerník. Kdo zónu přejede, naskočí sám a ztratí 8 % rychlosti.
- Saně: drž mezerník, ukazatel kmitá, pusť ho nahoře; pak 3 záběry ← → po 0,38 s.

**Režimy:** Asistovaný pomáhá s řízením, minutá brána +1,5 s. Manuální je čistá fyzika, minutá brána = diskvalifikace.
Osobní rekordy se ukládají v prohlížeči zvlášť pro každou disciplínu a režim.

## Ovládání na telefonu

Hraje se na výšku (telefon v ruce normálně) i na šířku, hra se přizpůsobí tomu, jak telefon držíš. Výchozí je ovládání náklonem (na iPhonu ťukni na „Ovládání náklonem“ kvůli povolení).
Před jízdou drž telefon, jak ti sedí, a ťukni: to je kalibrace. Náklon do stran = oblouk, horní okraj od sebe = vajíčko,
k sobě = záklon. Ťuknutí kamkoli = předskok. Dotyk: levý palec páčka, pravý palec předskok. Dvěma prsty 2× = znovu.
V korytě platí totéž: držený prst (u Dotyku pravý palec) stabilizuje skeleton a saně.
Při startu je levá a pravá polovina obrazovky ťuk vlevo / vpravo a kulaté tlačítko START dole uprostřed je akce.
Disciplínu, režim a nastavení (ovládání, citlivost, klidná kamera, zvuk, jazyk, přezdívka) vybereš v menu.
Kontrola znamének náklonu: `?gyrotest`.

## Vývoj

```
npm install
npm run dev        # vývojový server
npm test           # vitest: zlaté běhy, determinismus, TrackFrame
npm run golden     # porovnání se zlatými hodnotami refsim
npm run sim -- --discipline bob --scenario bot
npm run plot       # půdorys tratí do run/*.svg
npm run shots      # 8 míst každé disciplíny do docs/shots/ (na šířku i na výšku), start bobu a výsledky do run/ (preview na portu 5188)
npm run icons      # PNG ikony z public/icon.svg (zdroj ikony, i pro olin.now)
npm run build
```

Referenční fyzika: `plans/ref/sjezd_refsim.py` (Python 3 bez závislostí), zlaté hodnoty `plans/ref/sjezd_golden.json`.
