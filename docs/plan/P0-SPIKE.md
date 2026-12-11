# P0 detail: Extension spike

Parent: `PLAN.md`. Purpose: learn the real 1688 data. Throwaway-quality code is fine, but findings must be written down.

## Scope
**In:** capture order data from a page the user opens, save samples, answer the open questions.
**Out:** server, DB, parsing, UI, Excel, auto snapshot loop. P0 has no server; the extension only saves files locally.

## Status (Dec 11, 2026)
| Task | State |
| --- | --- |
| T1 skeleton | Done, committed |
| T2 capture | Done, committed (hook with URL allowlist + success filter; popup download). Needs one re-test in Chrome after rebuild |
| T3 order response | Field map done from 1 order + 1 snapshot (`P0-FINDINGS.md` §3b). Skipped for now: 1-item order, 2nd order, multi-parcel order, category names |
| T4 snapshot check | **Done, tested in Chrome (Dec 11).** Loop built in the background worker (random 2–4.5 s delay, captcha pause); manual test steps passed. Remaining small points listed in T4 summary |
| T5 fixtures | Done: whitelist mock script, `order-1.json` + `snapshot-1.json` generated and reviewed clean |
| T6 SEO prompts | **Dropped from P0** (Dec 11, 2026): prompt tuning belongs to M2 (SEO content), where it is tested in the real app |
| T7 findings | Done: `P0-FINDINGS.md` finalized (exit criteria check + M1 handoff added) |

**P0 approved by the user on Dec 11, 2026.** Next: `M1-ORDER-TO-EXCEL.md`.

Decision: product description is not fetched; only specs/attributes feed the AI. Description quality is a later-phase concern.

## Who does what
| Step | Owner |
| --- | --- |
| Build extension, write notes template | Claude |
| Open 1688, browse paid orders, load extension, click capture | User |
| Mask samples (names, addresses, phones) | User, then Claude checks the masked copy |
| Analyze masked samples, write findings | Claude |

Claude never opens 1688.com or reads `fixtures/raw/` (`SECURITY.md`).

## Tasks

### T1. Extension skeleton
- WXT + TypeScript in `apps/extension`, MV3, `host_permissions` for 1688 only.
- Match patterns: start broad on the order detail URL, narrow after T3.
- **Done:** extension loads in Chrome via "Load unpacked" and logs on an order page.

### T2. Capture network responses
- Inject a page-context script that wraps `fetch` and `XMLHttpRequest`; it only observes responses the page already makes (no extra requests).
- Keep every JSON response in memory: URL, status, body, timestamp.
- Popup: list captured entries (URL, size) with a **Download all as JSON** button.
- **Done:** on one order detail page, the downloaded file contains the response that holds the product lines.

### T3. Identify the order response
- User captures 3-5 paid orders (different: single item, many items, multiple variants, with shipping).
- Find which URL carries items, variants, unit price, quantity, totals, shipping, tracking number, seller.
- **Done:** one table in `P0-FINDINGS.md`: field needed by PRD, where it comes from, or "missing".

### T4. Snapshot check (only if T3 shows missing fields)
**Summary (Dec 11, 2026):**
- Known: snapshot page is client-rendered, data comes from signed mtop `view`; link built from `orderEntries[].id`.
- Decided: loop runs in the **background service worker**. It owns a queue persisted in `chrome.storage` (the worker is killed after ~30 s idle, so each step reads state, does one entry, writes state), opens one tab at a time (`active: false`), closes it after capture. The content script/hook only reports `{entryId, ok | captcha}` to the worker. Rejected: content script (no `chrome.tabs`, dies on navigation), offscreen document (no tabs API, iframe likely blocked), server (signed API, no login session, would mean calling 1688 internals).
- Captcha: stop the queue, mark `blocked`, bring the tab to front for the user, then a "Continue" button.
- Built (Dec 11, 2026): `entrypoints/background.ts` + `lib/snapshot-{config,targets,queue,runner,storage}.ts` + `lib/captcha-detector.ts`; popup section "Snapshot sản phẩm". Random delay 2–4.5 s, one tab per distinct `sourceId`, 30 s capture timeout. By hand, no captcha seen on snapshot pages. Captcha (slider popup) is **detected, never solved**: loop pauses, tab is brought to front, user drags the slider, the captured response resumes the loop automatically. Captcha selectors in `captcha-detector.ts` are guesses; the 30 s timeout is the safety net. Needs a real-Chrome test.
- Tested (Dec 11, 2026): user ran the loop in real Chrome, all manual steps passed (background tabs capture fine, start/stop/skip/resume work, one tab per distinct `sourceId`). Snapshot pages did not trigger a captcha, so the captcha selectors are still unverified against a real popup.
- Still open (non-blocking): old-snapshot lifetime (try an old order); real captcha selectors if one ever appears (the 30 s timeout covers it meanwhile); queue does not survive a browser restart by design (state is cleared per run).

- By hand in DevTools: is the snapshot URL in the order data? Is the page server-rendered? Same-site as the order page? (Answered: URL is built from `orderEntries[].id`; page is client-rendered via mtop.)
- Record what the snapshot adds (images, attributes). Description is ignored by decision.
- ~~Decide where the loop will run~~ → background service worker (see summary above).
- Measure a safe delay by hand-loading a few snapshots slowly; note any captcha or throttling. Do not script bulk requests.
- **Done:** answers to the snapshot open points in `PROJECT-STRUCTURE.md` §8.

### T5. Fixtures
- Raw samples go to `apps/server/test/fixtures/raw/` (gitignored).
- User runs `node scripts/mask-fixture.mjs <raw file> apps/server/test/fixtures/1688/<name>.json` (e.g. `order-multi-variant.json`). The script keeps only the Chinese order API and snapshot `view`, uses a **whitelist**: every value becomes a fake of the same shape (digit ids keep their length, timestamps stay timestamps, CJK stays CJK, URLs become `example.invalid`), same original gives the same fake, and only booleans, small numbers, prices and the enum values in `KEEP_KEYS` stay real. It strips URL query strings, refuses to write if a phone/email-like string remains, and prints key paths only (never values).
- Fix the script (not the output by hand) when the report shows something; rerun until the report is clean.
- Claude reviews the mock files for leftovers before commit. Reviewed Dec 11: `order-1.json` and `snapshot-1.json` clean.
- Decision (Dec 11): fixtures keep structure and formats only; AI quality is tested by hand in M2.
- **Done:** 1 order + 1 snapshot fixture committed; add more when a parser test needs a new shape.

### T6. SEO prompt trial: dropped
Decision (Dec 11, 2026): SEO prompts are designed and tuned in M2, when the AI layer exists and can be tried on real fixtures end to end. P0 only has to prove the data is there (specs/attributes/variants/category are in the fixtures).

### T7. Findings and decisions
- Write `docs/plan/P0-FINDINGS.md`: field map, snapshot verdict, delay, entrypoint patterns, prompts, risks.
- Update `PROJECT-STRUCTURE.md` §8 and `PLAN.md` M1 if findings change scope.
- **Done:** user reviews and approves; M1 can start.

## Order
T1 → T2 → T3 → T4 → T5 → T7 (T6 dropped, see above).

## Exit criteria
- Mock fixtures committed.
- Every PRD field is mapped to JSON, snapshot, or marked missing.
- Snapshot strategy decided (or confirmed unnecessary).

## Risks
| Risk | Mitigation |
| --- | --- |
| Order data is rendered into HTML, not JSON | Fall back to reading the DOM in the extension; record it in findings |
| Responses are encrypted or signed | Observe only; never call 1688 APIs ourselves |
| Captcha or throttling during manual tests | Stop, wait, slow down; keep the account safe |
| Samples leak personal data | Raw stays gitignored; Claude checks masked copies before commit |
