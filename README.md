# QuoteSnap

Turn supplier quotations from photos and PDFs into clean, checked spreadsheet data.

Small businesses, such as an electrical shop in Lahore, receive quotations from suppliers as PDFs or WhatsApp photos, and someone retypes every line into Excel. QuoteSnap reads the document with Google Gemini, extracts the supplier, line items and totals into a fixed structure, **checks that the numbers add up**, lets the user fix anything, and exports to Excel or CSV.

![QuoteSnap reviewing a supplier quotation](docs/screenshot.png)

## Features

- **Photos and PDFs:** JPG, PNG, WebP or PDF, by file picker, drag and drop, or paste.
- **Structured extraction:** Gemini returns JSON that must match a [zod](https://zod.dev) schema. Output that doesn't match is rejected and retried once, never shown as-is.
- **Arithmetic checks:** quantity × unit price, line items against the subtotal, and subtotal + tax + shipping − discount against the total. Mismatches are highlighted with an explanation, so a supplier's own mistakes are caught too.
- **Two-model escalation:** a fast model reads every document. If its result fails the arithmetic checks (typically messy handwriting), a slower, more accurate model re-reads it and the result with fewer problems wins. Easy quotes come back in seconds and hard ones still come out right.
- **Handwriting and alternatives:** alternative prices, crossed-out values and "or this model" options are kept as notes on the line instead of being lost or turned into extra items.
- **Review before export:** an editable table next to the original document, with totals rechecked as you type.
- **Excel and CSV export:** generated in the browser. CSV output is protected against formula injection.
- **Honest about uncertainty:** values that can't be read come back empty instead of guessed.

## How it works

```
Browser                                Next.js server                    Gemini
───────                                ──────────────                    ──────
upload ──── POST /api/extract ───────▶ check size, detect type from
                                       file bytes (not the name)
                                       send document + prompt +  ──────▶ structured JSON
                                       JSON schema
                                       validate with zod, normalise ◀───
editable quote ◀── { quote } ──────────
validate on every edit (pure function)
export CSV / XLSX in the browser
```

| Path                       | Responsibility                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/quote/schema.ts`      | The quotation's shape, defined once. Produces the JSON Schema sent to Gemini, checks the response, and provides the TypeScript types. |
| `lib/gemini.ts`            | Server-only Gemini client: prompt, timeout, one retry, and translation of errors into error types.                                    |
| `lib/quote/validate.ts`    | Pure arithmetic and completeness checks, shared by the UI and the tests.                                                              |
| `lib/quote/export.ts`      | CSV and Excel export.                                                                                                                 |
| `app/api/extract/route.ts` | Upload checks and a consistent `{ error: { code, message } }` response format.                                                        |
| `components/quote/*`       | Upload, preview, editor, issue list and export UI.                                                                                    |

The API key stays on the server: `lib/env.ts` and `lib/gemini.ts` import `server-only`, so including them in browser code fails the build.

## Getting started

Requirements: Node.js 22+ and a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
npm install
cp .env.example .env.local   # then add your GEMINI_API_KEY
npm run dev
```

Open http://localhost:3000 and click **Try a sample quotation**.

| Variable                | Required | Default                              |
| ----------------------- | -------- | ------------------------------------ |
| `GEMINI_API_KEY`        | yes      |                                      |
| `GEMINI_MODEL`          | no       | `gemini-flash-lite-latest`           |
| `GEMINI_FALLBACK_MODEL` | no       | `gemini-3.5-flash` (`none` disables) |

## Scripts

| Command                              | Purpose                                    |
| ------------------------------------ | ------------------------------------------ |
| `npm run dev`                        | Development server                         |
| `npm run build` / `npm start`        | Production build and server                |
| `npm test`                           | Unit and API tests (Vitest, Gemini mocked) |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript strict mode          |
| `npm run format`                     | Prettier                                   |

CI runs all of these on every push (`.github/workflows/ci.yml`).

## Tech stack

Next.js 16 (App Router) · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui · Google Gen AI SDK · zod · ExcelJS · Vitest

## Roadmap

- Compare quotations from several suppliers and highlight the cheapest supplier for each item
- Save quotes and their history (Postgres + Prisma)
- Accounts and per-user rate limiting

## Notes

The sample quotation in `public/samples` is generated and the businesses in it are fictional. AI extraction can misread documents, which is why every result goes through the review step.
