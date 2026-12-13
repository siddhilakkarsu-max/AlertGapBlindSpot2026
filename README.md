# AlertGap: emergency alerts in your language

**Live site:** https://siddhilakkarsu-max.github.io/AlertGapBlindSpot2026/ (opens in any browser, nothing to install)

## Summary

In a disaster, the alert on your phone is often the first warning you get. But an alert you can't read can't protect you. AlertGap maps where US emergency alerts will still fail people because of language, and helps communities translate alerts before the next disaster.

## Problem

After the headlines about the 2023 Lahaina wildfire, where many families speak Ilocano, the FCC voted to send phone alerts in English plus 13 languages. But the rule only takes effect in June 2028, local agencies aren't required to use it, and it leaves out languages like Ilocano, Hmong, Samoan, Navajo and Somali.

Using Census data for all 3,222 US counties and FEMA's National Risk Index, we found that 1.8 million people with limited English speak a language the 2028 alerts won't cover, and 1.2 million live in high-risk counties. Machine translation is less reliable in less common languages. We found no public, nationwide map of this problem and no reviewed translations of the FCC's 18 official alert messages.

## What it does

Search any county, town or ZIP code to see its language gap and top hazards. Read official alerts in your language, compare a translation with the English, or submit your own. A translation is approved only after two different reviewers check it, never by its own author. AlertGap also shows live National Weather Service warnings and gives emergency managers a printable county brief.

## Who it helps

Residents with limited English, community translators and emergency managers.

## What it can't do yet

Census data groups some languages together, so our numbers are estimates. Community translations are not official. Our Ilocano examples are AI drafts that no speaker has reviewed yet. AI tools wrote most of our code; we directed it, tested it and can explain it. The full list is [below](#limitations).

---

## How to run it

**Easiest:** open the [live site](https://siddhilakkarsu-max.github.io/AlertGapBlindSpot2026/).

**On your own computer:** you need Python 3. From the repository folder, run:

```bash
python -m http.server 8000
```

Then open http://localhost:8000. All data files are included, so no downloads, accounts or API keys are needed.

**Rebuild the county data from the public sources (optional):**

```bash
pip install requests
python scripts/build_data.py
```

**Run the tests (optional):**

```bash
python -m pytest tests                      # review rules for the shared library
ALERTGAP_URL=http://localhost:8000/ node scripts/check_review_flow.cjs   # needs Playwright
```

The other browser tests (`check_live_alerts.cjs`, `check_practice_brief.cjs`, `check_shared_review.cjs`) run the same way.

## The pages

| Page | File | What you can do |
|---|---|---|
| Live alerts | `index.html` opens `alerts.html` | Choose a county to read current National Weather Service warnings. Your last choice opens on your next visit. Save several areas to switch between them. |
| Home | `welcome.html` | See what AlertGap is and pick a tool. Try a demo for a country outside the US. |
| Gap map | `map.html` | See every county shaded by outreach priority, open a county card, and see the top 25 counties. |
| Check a translation | `check.html` | Read a warning in another language next to the English, mark wording that's unclear, and save a check or a problem report. |
| Translation library | `translate.html` | Add a translation of one of the 18 FCC alerts, see which ones still need review, and review other people's work. |
| Simulated alert | on `alerts.html` | Pick a disaster and get a practice phone-style emergency alert in English, labeled as a simulation. It can also appear as a real notification on your device. Tapping it opens AlertGap's checker or translation library for that exact message in your language. Nothing is sent to anyone else. |
| Practice alert | `practice.html` | See an example alert for your county in your language, listen to it, and take a quick picture quiz to check you understood it. |
| Gap brief | `brief.html` | Print a one-page brief for a county, or a national summary with a draft comment for the FCC. |
| About | `about.html` | Read how the numbers are made and what AlertGap can't do. |

The site itself can switch between English, French, Ilocano, Spanish and Arabic (right to left). These interface translations are AI-assisted and still need review by fluent speakers.

## How the numbers are made

| Data | Source |
|---|---|
| People who speak English less than "very well", by language group and county, with margins of error | US Census ACS 2020–2024, table C16001 |
| Disaster risk by county (overall and by hazard) | FEMA National Risk Index v1.20 (December 2025) |
| Languages the 2028 alerts will cover | FCC multilingual Wireless Emergency Alert rule |
| The 18 official alert messages and 237 official translations | FCC templates (Jan 8, 2025) and [FCC order DA 25-12, Appendix D](https://docs.fcc.gov/public/attachments/DA-25-12A1.pdf#page=29) |
| County shapes, with Puerto Rico as an inset | US Census Bureau 2023 boundaries, via the us-atlas package |

1. The Census splits languages into 12 groups. We label each group **covered** (every language in it gets an FCC alert), **uncovered** (none do) or **mixed** (some do).
2. The **documented gap** counts people with limited English in the uncovered groups. That's where the 1.8 million comes from.
3. The **possible gap** counts the mixed groups, about 3.1 million more people. We keep it separate because the Census doesn't say how those groups split.
4. Every sum carries a margin of error, using the Census method (square root of the sum of the squared margins).
5. **Outreach priority** is the documented gap times the FEMA risk score, divided by 100. It ranks where to start. It does not count people who will miss a future alert.
6. Where FEMA has no rating (all 78 Puerto Rico municipios in v1.20), risk and priority stay empty and show as "No FEMA data". Those places are listed after the ranked counties, never ranked as low risk.

## How translations are reviewed

- Every bracketed fill-in part in the English, such as [LOCATION] or [TIME], must appear in the translation the same number of times. Alerting tools fill those in automatically, so a missing one would leave out where or when.
- A translation is approved only after **two approvals of the current version** from two people other than its author.
- Editing the wording starts a new version and clears the old approvals, so an old vote never approves new wording.
- **Shared library:** each shared translation is a GitHub issue made with a form. Reviewers comment `/approve CODE` or `/flag <problem>`, and anyone can comment `/revise` with new wording. A GitHub Action (`.github/workflows/translations.yml`) runs `scripts/build_translations.py` after every issue or comment and rebuilds `data/translations.json`, which the site reads.
- Translations saved "in this browser" stay on that device.

Review submissions improve the shared translation library. Residents can read warnings without giving an email address or phone number.

## Live alerts

For optional email and text delivery, follow the [notification service setup guide](docs/NOTIFICATIONS.md). It covers hosting, sender accounts, scheduled checks, verification and unsubscribing.

The live alerts page reads the National Weather Service's public alert feed for the chosen county while the page is open. Each warning shows a summary and its wording in the selected alert language. AlertGap checks the agency's translation first, then the browser's translator. If neither can provide the wording, the page can send public warning text and language codes to [MyMemory](https://mymemory.translated.net/doc/spec.php). Machine translations are labeled. The link on each warning opens the NWS source. If translation is unavailable, the page says so. The device saves the last successful feed and available agency translations for offline reading and marks current conditions as unknown. The feed does not cover every local evacuation order.

## Who else works on this (what we searched)

- **GAO (January 2026):** found that from December 2019 to December 2024, state and local alerting authorities mostly sent English-only phone alerts. ([GAO-26-107680](https://www.gao.gov/products/gao-26-107680))
- **National Weather Service:** pilots AI translation of some forecasts and warnings into Spanish, Simplified Chinese, Vietnamese, French and Samoan, in about a quarter of forecast offices as of December 2025 (same GAO report).
- **FCC:** alert templates in English, 13 languages and ASL, required by June 12, 2028, and optional for local alerting authorities to use.
- **Reviewed message libraries:** Portland PublicAlerts and California OES publish reviewed messages for their own areas. AlertGap links to them instead of copying them.
- **Washington State Emergency Management** maps languages for its own counties, without disaster risk.
- **FEMA** analyzes the languages of affected areas after each disaster, internally.

**What we didn't find:** a public, nationwide county map that separates the languages the 2028 alerts cover from those they don't, set beside disaster risk, plus an open, two-reviewer process for translating those exact 18 alerts.

## Limitations

- The Census groups some languages together (Ilocano is counted with Samoan, Hawaiian and others), so the map shows language groups, not single languages.
- Census figures are survey estimates with margins of error.
- Community translations are **not** official FCC wording, and the site labels them that way.
- Our two Ilocano examples (fire and earthquake) are AI drafts that no fluent speaker has reviewed yet.
- Reviewers' language skills are self-reported, and the shared library needs a GitHub account, which is a barrier for some people.
- The [Maui County pilot](docs/PILOT_MAUI.md) is a plan. No partner has agreed yet.
- Examples outside the US and Canada are flood and heat examples we wrote from IFRC guidance, not official warnings.

## Project files

- **Pages:** the `.html` files listed above, with shared styles in `style.css`, `shell.css` and `interior.css`.
- **Logic:** `app.js` (gap map), `resident-page.js` and `resident-alerts.js` (live alerts), `check.js` (checker), `library.js`, `records.js` and `review-store.js` (translation library and review rules), `practice.js`, `brief.js`, `locale.js` (site languages).
- **Data:** `data/` (all included). Built by the scripts in `scripts/`.
- **How the code works:** [docs/HOW_THE_CODE_WORKS.md](docs/HOW_THE_CODE_WORKS.md). Every file also has plain-English comments.

## Credits and AI use

Every outside library, data source, image and AI tool, with its licence, is listed in [CREDITS.md](CREDITS.md).

Claude (Anthropic) was used for research on the problem and data sources, and wrote most of the code, tests and documentation, directed and reviewed by the team. OpenAI Codex built and tested the translation checker and drafted the two Ilocano examples, which are labeled as AI drafts.
