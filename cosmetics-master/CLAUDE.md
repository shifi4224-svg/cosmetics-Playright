# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **Playwright automation test suite** for the Israeli Ministry of Health cosmetics portal (`cnptest.health.gov.il` / `cnpdev.health.gov.il`). It tests the full regulatory workflow: registering cosmetics dealers, filing product notifications, managing employees, and syncing data with the Tipulit back-office system (`rakefett.moh.health.gov.il/cosmeticsBackend`).

## Running Tests

```bash
npx playwright test                                          # run all tests
npx playwright test Tests/02_dealer-registration.spec.js    # run a single spec
npx playwright test --headed                                 # already default (headless: false)
npx playwright test --project=chromium                      # explicit project
```

There is no useful `npm test` script — use Playwright CLI directly.

## Test Ordering Is Critical

The numbered spec files (01–21) **must run in order**. Tests 01–07 create businesses and RP records that tests 08–21 depend on. `global-setup.js` runs before every test run and will **abort the entire run** if:
- `businesses.json` is missing (it auto-copies from `businesses.template.json` and aborts)
- Any of the four business keys (`taagid`, `lo_taagid`, `rp_taagid`, `taagid_naot`) is empty
- Any of the RP-linked flags (`taagid_rp`, `lo_taagid_rp`, etc.) is missing or `false`

If tests fail to start, check `Data/businesses.json` first.

## Architecture

### Page Objects (`Pages/`)

All page classes share the same constructor signature: `constructor(page, po, env, log)`.
- `page` — Playwright page instance
- `po` — shared object graph (allows cross-page calls and shared data functions)
- `env` — runtime configuration (URLs, credentials, test data)
- `log` — defaults to `console`

Key files:
- **`SharedUtils.js`** — central utility class; its methods are bound onto `po` in every `beforeEach` (see pattern below)
- **`Dealer.js`** — full dealer registration wizard (largest flows, multiple steps)
- **`RegulationNotification.js`** — product notification creation and management (largest file at ~74 KB)
- **`RegulationItem.js`** — adds cosmetics items to the regulatory database
- **`RegulationRP.js`** / **`RegulationTaagidRP.js`** — registers a Responsible Representative for non-corp / corp businesses
- **`Address.js`** — address entry sub-flow, used as a sub-component inside Dealer and others
- **`LoginPage.js`** — `LoginDev()` uses ID + birth year; `Login()` uses OTP via email
- **`Files.js`** — file upload interactions and size-validation tests

Back-office (Tipulit) page objects live in **`Pages/TipulitPages/`** and are used only by specs 14 and 21.

### Standard `beforeEach` Pattern

Every spec file follows this identical pattern:

```js
test.beforeEach(async ({ page }) => {
    env = { url: process.env.BASE_URL || '...', user: process.env.USER_ID || '...', ... };
    po = {};
    po.dataFolder = path.join(__dirname, '../Data');
    po.pagesDealer = { Page1: async () => {}, Page2: async () => {}, Page3: async () => {} }; // legacy stubs

    sharedUtils = new SharedUtils(page, po, env, console);
    po.ReadFileUpdate = sharedUtils.ReadFileUpdate.bind(sharedUtils);
    po.GetRandomValidID = sharedUtils.GetRandomValidID.bind(sharedUtils);
    // ... bind other SharedUtils methods onto po ...

    po.loginPage = new LoginPage(page, po, env, console);
    po.address = new AddressPage(page, po, env, console);
    // ... other pages ...
    await po.loginPage.LoginDev();
});
```

### Data Files (`Data/`)

- **`businesses.json`** — runtime state; stores generated business names keyed by type (`taagid`, `lo_taagid`, `taagid_naot`, `rp_taagid`) and RP-linked flags. Written by `sharedUtils.WriteBusiness(key, value)`, read by `sharedUtils.ReadBusiness(key)`.
- **`dealer.txt`** — format: `businessId,businessName,counter`. The counter is auto-incremented by `SharedUtils.ReadFileUpdate()` on each run to produce unique names. After reading, the file is immediately re-written with incremented values.
- **`characters.txt`** — one character per line; iterated by `SharedUtils.CheckCharacters()` to validate which characters a field accepts.
- **`test-data.csv`**, **`notification-data.csv`**, **`validation-data.csv`** — parametric test data for CSV-driven agents.
- PDF and image files of various sizes — used by `Files.js` for upload and size-limit tests.

### SharedUtils Key Methods

- `ReadFileUpdate(path)` — reads comma-delimited file, increments fields [0] and [2], writes back, returns lines array
- `ReadBusiness(key)` / `WriteBusiness(key, value)` — read/write named entries in `businesses.json`
- `GetRandomValidID()` — generates a valid 9-digit Israeli ID with correct Luhn check digit
- `CheckCharacters(locator, fieldName, allowedChars)` — character-by-character field validation using `characters.txt`
- `CheckMaxLength(locator, fieldName, maxLen)` — validates max-length enforcement
- `isVisibleSafe(locatorOrString, timeout)` — safe visibility check that never throws
- `SafeFill(locator, value)` — clears then types a value sequentially

## Environment Variables (`.env`)

```
BASE_URL=https://cnptest.health.gov.il
USER_ID=322638727
USER_BIRTH_YEAR=2000
USER_NAME=שפרה הקר
TELEFON=0501234567
EMAIL=test@test.com
HOUSE_NUMBER=5
```

For Tipulit back-office tests (specs 14, 21), also set `TIPULIT_URL`, `TIPULIT_USER`, `TIPULIT_PASSWORD`.

## Playwright Config Highlights

- `headless: false` always — browser is always visible
- `viewport: null` + `--start-maximized --force-device-scale-factor=0.7`
- `screenshot: 'only-on-failure'`
- `globalSetup: './global-setup'`
- Only the 21 numbered spec files are included via `testMatch`; `.bak`, `.skip`, and legacy stubs are ignored
