# Mock Data: UI design

How the tool's UI remote looks and behaves. Shared visual rules are in [DESIGN.md](../../../docs/design/DESIGN.md); code layout follows [UI_CONVENTIONS.md](../../../docs/conventions/UI_CONVENTIONS.md). The data model, checks and formats are in [ENGINE.md](./ENGINE.md).

## Layout

| Area | Desktop (> 900 px) | Mobile |
|---|---|---|
| Toolbar | Left: Import, Export, Clear all (secondary, icons). Right: **Options** button (icon and label only, fixed width), then **Generate** (primary). Options opens a popover with Seed and data locale (`EN` / `VI`); it closes on Escape or a click outside, and the button turns accent when the seed is invalid | Wraps onto two lines; Generate keeps full width; the popover opens inline under the button, pushing Generate down |
| Workspace | Schema (left, 5) and Output (right, 7) side by side, each scrolling on its own | A Schema / Output switch; Generate switches to Output |

## Schema panel

- A list of **table cards** and an **Add table** button at the end. A new table is named `table_<n>` and starts with an `id` increment primary key and 10 fixed rows.
- **Table header:** name field and a **Remove table** text button (trash icon, accent outline) on the right; the row count control (Fixed / Per parent with its fields) sits on the line below. Inputs, selects and segmented controls are all 42px high.
  - Row count: a segmented control **Fixed** / **Per parent**. Fixed shows one number field. Per parent shows a select of the table's foreign key columns and `min`–`max` fields, read as "each `<parent>` has 0–5 rows".
- **Columns:** one row per column: name field, type select (grouped: Keys, Numbers, Dates, Text, People, Places, Internet, Other), and a small borderless ✕ that removes the column, all on one line. Under it a **Column options** accordion (closed by default) holds the type's options, **Nullable** (checkbox, with a % field when on) and **Unique** (checkbox). It opens by itself when one of those fields gets an issue, and stays under the user's control after that. A heading row ("Column name", "Data type") labels the columns above the list. **Add column** under the last row adds a `fullName` column.
  - Type options: integer/decimal `min`, `max` (and decimals); date/datetime `from`, `to` date fields; string `min`–`max` length; enum a comma-separated values field; constant a value field; primary key a strategy select (`Increment` with `start`, `UUID`); foreign key a select of tables (including its own).
  - Primary key rows hide Nullable and Unique.
- **Issues:** `checkSchema()` runs on every change. Each issue shows under its table or column in accent text with an alert icon; the field gets `aria-invalid`. While issues exist, Generate is disabled and a line under the toolbar counts them ("2 problems in the schema").

## Output panel

- **Tabs:** JSON, XML, CSV, SQL (`role="tablist"`). The chosen tab is the request's `output.format` and is saved with the schema.
- **Format controls** under the tabs, shown only once there is data: XML columns **Elements** / **Attributes**; SQL dialect **MySQL** / **PostgreSQL** / **MSSQL**; CSV a table select (preview and copy only; download zips all tables).
- **Preview:** a read-only `CodeViewer` (ui-kit) with the language for the tab (JSON, XML, SQL; CSV as plain text), pretty-printed, line numbers, folding, search with Ctrl/Cmd+F. At most 100 rows per table; when rows were cut, a note says "Preview shows the first 100 rows of each table. Copy and Download include all rows."
- **Footer:** row total, minified size (e.g. `1,250 rows · 182 KB`), **Copy** and **Download**. Copy writes the minified text (for CSV: the selected table) and shows "Copied" for 2 s. Download saves the file from `toOutputFile()`.
- **Seed used:** after generating, "Seed 482913" with a button that puts it into the seed field, so the next Generate repeats the data.
- **States:** while the schema and options are the untouched sample, the prebuilt sample dataset is shown (seed 1). Otherwise, before the first Generate, an empty state with a short hint. After the schema or options change, a "Schema changed, generate again" note stays above the preview until the next Generate. `OUTPUT_TOO_LARGE` replaces the preview of that format with the message; Copy and Download are disabled for it; other formats stay usable.

## Persistence

- The full request (`schema`, `options`, `output`) is saved to `localStorage` under `goblin.mock-data.request` 500 ms after the last change.
- On load: a saved value that passes the Zod schema is used; otherwise the sample schema. Generated data is not saved.
- **Clear all** asks in an inline confirm bar ("Remove all tables?" Yes / Cancel), then leaves one empty table; it does not bring back the sample.
- **Export** downloads `mock-data-schema.json` (the request, pretty-printed). **Import** opens a `.json` file, validates it with Zod and `checkSchema()` and replaces the schema; an invalid file shows an error toast and keeps the current schema. Dropping a `.json` file on the schema panel does the same.

## Sample schema

Shown on the first visit (nothing saved):

| Table | Rows | Columns |
|---|---|---|
| `users` | 50 fixed | `id` increment, `full_name`, `email` unique, `phone` nullable 20 %, `city`, `created_at` datetime, `is_active` boolean |
| `products` | 20 fixed | `id` increment, `name` productName, `price` decimal 1–500 (2 digits), `stock` integer 0–1000 |
| `orders` | per parent `user_id`, 0–5 | `id` increment, `user_id` → `users`, `product_id` → `products`, `quantity` integer 1–5, `status` enum `pending, paid, shipped, cancelled`, `ordered_at` datetime |

Seed empty, locale following the UI language at first visit, output JSON. Its data is prebuilt: `shared/src/sampleData/en.ts` and `vi.ts` hold the dataset that `sampleRequest(locale)` gives with `sampleSeed` (1). The page loads the one for its locale as a small chunk when the request still equals the sample, so opening the tool runs no generator. `shared/tests/sampleData.test.ts` rebuilds both files and fails when they drift from the engine; after an engine or Faker change run `pnpm vitest -u` and commit them.

## Feedback

- Generate: spinner and "Generating…" while the engine loads or runs (`aria-busy`); errors from the engine (`TOO_MANY_CELLS`, `UNIQUE_EXHAUSTED`) show in the ui-kit `Toast` with the translated message.
- Copy, Download and import errors also use the toast.

## Accessibility

- Every field has a visible label or an `aria-label` that names its table and column ("Type of column email in users").
- Segmented controls are radio groups; tabs follow the WAI-ARIA tabs pattern with arrow keys.
- Remove buttons have accessible names; after removing a column, focus moves to the next column's name field, or to Add column.
- Issues are linked with `aria-describedby`; the issue count line is `aria-live="polite"`.

## Code layout

| Layer | Files |
|---|---|
| Page | `pages/ToolPage.tsx` |
| Components | `Toolbar`, `RunOptions` (Options button and popover with seed and data language; closes through ui-kit `useDismiss`), `SeedField`, `ClearConfirm`, `SchemaPanel`, `TableCard`, `RowCountField`, `ColumnRow`, `ColumnOptions` (the column options accordion body), `ColumnTypeSelect`, `ColumnTypeOptions`, `KeyTypeOptions`, `EnumValuesField`, `NumberField`, `IssueText`, `OutputPanel`, `OutputTabs`, `OutputControls`, `OutputFooter`, `SeedNote`, `MobileViewSwitch` |
| Hooks | `useSampleDataset` (prebuilt sample data on open), `useRequestState` (reducer, autosave, import), `useSchemaContext` (context with the reducer's dispatch, the issues and the tables), `useGenerate` (lazy-loads the engine, keeps the dataset), `useOutput` (preview text, minified text, size, limit error per format) |
| Lib | `requestReducer.ts`, `storage.ts`, `defaults.ts`, `issues.ts` (Zod errors and `checkSchema` issues per field), `languages.ts` (CodeMirror language per format); the sample schema is `sampleRequest()` in `@goblin/tool-mock-data-shared/sample`, which the tests also use |
| Styles | `styles/*.css`, classes prefixed `mock-data-` |

The engine is loaded with a dynamic `import()` on the first Generate, so Faker is not part of the tool's first load. `checkSchema()` and the Zod schemas are small and load with the page.
