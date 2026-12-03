# Where things stand

Done
- The network, the consoles, the Wireshark files, 51 scenarios, the four views, all screens, tips, About.
- Checked: `npm test` 82/82, `npm run check:wireshark` all captures, `npm run check:site` at 1280×720, 1440×900 and 1728×1080.
- Old code removed here. It is in the tag `globe-version-dec3` and in the folder `paknet-globe-version (saved 3 Dec)` next to this one.

After the site, done
- Packet Tracer: the nine cities are built in `docs/packet-tracer/PAKNET.pkt` (Packet Tracer 9.0.1). Cisco's routes are the same as ours: 156 of 156, after the cut Multan to Lahore 149 of 149, and 4 of 4 `tracert` runs. Their answers are in `cisco-output/`, and `npm test` compares them every time. What to show and what may be asked: `docs/packet-tracer/README.md`.
- Experiments and charts: `scripts/experiments.mjs`, `scripts/charts.py`, `docs/results/`. Pictures: `docs/pictures/` (`scripts/pictures.mjs`).
- New Word report: `docs/PAKNET-report-new.docx` (`scripts/report.mjs`). The names are missing; page breaks not checked in Word. The old report with the author's edits is untouched.

Online since 3 December 2026: https://snadishah.github.io/paknet-live/ (repository `snadishah/paknet-live`, the three files of `dist/`; the old site is its tag `globe-version-dec3`). `main` is the new version; the old code is the tag `globe-version-dec3`.

Checked on 3 December 2026: 79 tests, Wireshark, a visitor with a real mouse at three sizes, 354 button presses, and about 4,500 looks for overlapping text.

Still to do (set aside by the author)
1. Slides with a speaking script (7 to 8 minutes) and which scenarios to show live.
2. Viva sheet.
3. The author: names in the new Word report, and a look at its page breaks. Try the Packet Tracer file once alone before the viva.

Added on 3 December 2026, late
- **Muzaffarabad** is the 12th city (router `muz`, network 198.18.12.0/24, one cable to Islamabad). It stands last in `CITIES` and `LINKS`, because the place in these lists gives the router ids and the cable addresses. The nine cities in Packet Tracer are not touched by it.
- The map and the globe colour **all of Jammu and Kashmir**, with the Line of Control as a dashed line and the words "Jammu and Kashmir (disputed)". The author chose this (close to Pakistan's official map). Data: `scripts/fetch-kashmir.mjs`, then the two `bake` scripts.
- Scenario 51, "A city with only one cable" (`single` in `src/labs/ch5.js`).
- Cable names that should be hidden lay in the top left corner of the globe. Fixed in `src/world/tags.js`; `check:text` now reports any label that was never put in its place.

Good to know
- `.cache/` (not in git) has the downloaded map tiles and small test tools: `.cache/tour.mjs` plays scenarios and makes picture sheets.
- A cost in OSPF counts for one direction. Lahore to Quetta goes through Peshawar, not Sukkur (152 against 154).
