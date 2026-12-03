# Where things stand

Done
- The network, the consoles, the Wireshark files, 50 scenarios, the four views, all screens, tips, About.
- Checked: `npm test` 79/79, `npm run check:wireshark` all captures, `npm run check:site` at 1280×720, 1440×900 and 1728×1080.
- Old code removed here. It is in the tag `globe-version-dec3` and in the folder `paknet-globe-version (saved 3 Dec)` next to this one.

After the site, done
- Packet Tracer kit: `docs/packet-tracer/` (steps, commands, expected tables). Not yet tried in Packet Tracer itself.
- Experiments and charts: `scripts/experiments.mjs`, `scripts/charts.py`, `docs/results/`. Pictures: `docs/pictures/` (`scripts/pictures.mjs`).
- New Word report: `docs/PAKNET-report-new.docx` (`scripts/report.mjs`). Names and Packet Tracer screenshots are missing; page breaks not checked in Word. The old report with the author's edits is untouched.

Online since 3 December 2026: https://snadishah.github.io/paknet-live/ (repository `snadishah/paknet-live`, the three files of `dist/`; the old site is its tag `globe-version-dec3`). `main` is the new version; the old code is the tag `globe-version-dec3`.

Checked on 3 December 2026: 79 tests, Wireshark, a visitor with a real mouse at three sizes, 354 button presses, and about 4,500 looks for overlapping text.

Still to do (set aside by the author)
1. Slides with a speaking script (7 to 8 minutes) and which scenarios to show live.
2. Viva sheet.
3. The author: names and Packet Tracer screenshots in the new Word report, and a look at its page breaks.

Good to know
- `.cache/` (not in git) has the downloaded map tiles and small test tools: `.cache/tour.mjs` plays scenarios and makes picture sheets.
- A cost in OSPF counts for one direction. Lahore to Quetta goes through Peshawar, not Sukkur (152 against 154).
