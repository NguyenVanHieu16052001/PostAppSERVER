# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Two independent apps for one shop. The Vercel app in `web/` is described at the end; everything before that section is about the original: a Flask API (`postApp.py`) and a single-page vanilla JS frontend (`index.html`). There is no database, build step, linter, test suite or `requirements.txt`. UI text, comments and many identifiers are Vietnamese.

## Running

```
pip install flask flask-cors openpyxl reportlab
python postApp.py
```

- Run from this directory: `HangHoa.xlsx`, `PDFtoPrinter.exe` and all output files use paths relative to the working directory.
- The server binds to `192.168.1.99:8080`, so it only starts on a machine holding that IP. The same address is hardcoded in every `fetch` call in `index.html`; to run elsewhere, change both files.
- Flask does not serve the frontend (`/` returns a greeting string). Open `index.html` directly in a browser.
- Printing is Windows-only (`PDFtoPrinter.exe`, default printer). `POST /api/true` really prints; use `/api/false` when testing. Both write to the day's sales workbook.

## Architecture

**Product catalogue**: `HangHoa.xlsx` is loaded once at startup into `san_pham_dict` (`{product code string: int price}`), using column A (`OBJID`) and column I (`PRICE1`) of the active sheet. Catalogue changes need a restart. Routes are defined inside `if len(san_pham_dict) != 0`, so if nothing loads, `app` is never created and startup fails with a `NameError`; look for the earlier `ERR read file Excel` message. A bad row stops loading but keeps the rows before it.

**Carts**: server-side module globals shared by all clients, lost on restart. `cart_data` is purchases (Hàng Mua, cart id `1`) and `cart_data_hang_tra` is returns (Hàng Trả, cart id `2`). Both have the shape `{product_id: [quantity, unit_price]}`, and cart endpoints return them as a two-element array `[purchases, returns]`. The frontend refetches `/api/cart` after each change instead of keeping its own state.

**Adding items** (`POST /api/cart/add/<cart_id>`): `price: 0` means look the price up in the catalogue (barcode scan). Product id `2` is a sentinel for a manually priced item: it is stored under a generated `New<HH_MM_SS>` key, and merged with an existing `New…` entry of the same price.

**Checkout** (`POST /api/<check_printer>`, `tao_hoa_don_2`): takes only `so_tien_giam` (discount in VND, computed by the frontend) and reads items from the server carts. It then:
1. Appends the sale to `DD_MM_YYYY.xlsx`, on a sheet per hour (e.g. `14H`), and adds the net amount to the day's running revenue in `DoanhThu!A1`.
2. Unless the path is `/api/false`, builds a receipt PDF at `DD_MM_YYYY/HH_MM_SS.pdf` (kept after printing) and prints it.

The carts are cleared before the workbook is saved, so a failed save (for example, the file is open in Excel) loses the sale. Receipt text is unaccented; the PDF uses ReportLab's default font, so accented Vietnamese would need a registered Unicode font.

## Gotchas

- `POST /api` (`tao_hoa_don`) is an older, near-duplicate checkout that takes the items in the request body. The frontend does not use it. It differs from the current one: returns are added to the total rather than subtracted, and the PDF is deleted after printing. Receipt changes belong in `tao_hoa_don_2`.
- Cart endpoints report failures as HTTP 200 with an `error` key, while the frontend only checks the status code.
- `GET /api/<int:product_id>` looks up an int in a string-keyed dict, so it always returns 404.
- Daily workbooks and receipt folders are created in the repo root and there is no `.gitignore`; don't commit them.

## `web/`: the Vercel app

A separate Next.js + TypeScript app that replaces the workflow above without a catalogue: pick a category, type a price, print. It shares no code with the Flask app. User-facing docs are in `web/README.md`.

Run from `web/`:

```
npm run dev                          # needs APP_PASSWORD and AUTH_SECRET in .env.local
npm run typecheck; npm run lint; npm test
npx vitest run tests/money.test.ts   # one unit test file
npm run build; npm run e2e           # e2e uses the installed Chrome and the built app
npx playwright test -g "offline"     # one browser test
```

- **Offline first** (`lib/store.ts`): every change goes through `put()`, which writes IndexedDB, then `POST /api/sync` pushes unsent records and pulls everything with a newer `rev`. Conflicts resolve by highest `updatedAt`. Devices keep about 35 days of invoices; older days come from `GET /api/invoices`.
- **Server** (`lib/db.ts`): Neon when `DATABASE_URL` is set, otherwise PGlite, which is refused on Vercel. All writes go through `write()`, which takes an advisory lock so `rev` order equals commit order; bypassing it can make clients miss rows. Tables are created on first connection.
- **Schema**: a changed field in `lib/types.ts` must also change in `lib/schema.ts`, or the server rejects the record and it stays on the device only. The server recomputes invoice totals with `lib/money.ts`.
- **Printing**: `components/Receipt.tsx` is the only receipt renderer (preview, designer, print). `PrintHost.tsx` measures it and sets `@page` before `window.print()`. The browser cannot report whether paper came out, so invoices are saved before printing.
- **Sale screen**: `Sale.tsx` keeps the draft in a ref so fast key presses do not act on stale state. Shortcuts avoid letters because Vietnamese input methods rewrite them.
