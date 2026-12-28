# Screenshot: UI design

How the tool's UI remote looks and behaves. Shared visual rules are in [DESIGN.md](../../../docs/design/DESIGN.md); code layout follows [UI_CONVENTIONS.md](../../../docs/conventions/UI_CONVENTIONS.md). The request and the error codes are in [openapi.yaml](./openapi.yaml).

## Layout

| Area | Desktop (> 900 px) | Mobile |
|---|---|---|
| Panes | Form (left, 5) and result (right, 7) side by side | One column: form, then result |

## Form

- **Page URL.** A URL without a scheme gets `https://`. Enter captures.
- **Device:** Desktop / Tablet / Mobile / Other / Custom. **Other** shows a list of device names with their sizes, loaded when first needed. **Custom** shows Width, Height and Scale.
- **What to capture:** Screen / Full page / Section (CSS selector) / Area (X, Y, Width, Height).
- **Format:** PNG / JPEG / WebP. **Quality** shows for JPEG and WebP. **Extra wait (ms)** is optional.
- A field shows its message after the user leaves it or selects **Capture**. The body is checked with the shared Zod schema.
- Only the fields that the choices need are sent.

## Result

- Before the first capture: a short hint.
- While capturing: the button and the status line say so, with "up to a minute". A new capture cancels the one that runs.
- After: pixel size, byte size, **Download** (`screenshot.png`, `.jpg` or `.webp`) and the image, which scrolls inside the pane. Changing the form does not change this file.
- A note says the page may not be complete when `x-page-ready` is `false`.
- An error replaces the image with a translated message for its `code`.

## Code layout

| Layer | Files |
|---|---|
| Page | `pages/ToolPage.tsx` |
| Components | `CaptureForm`, `DeviceFields`, `DeviceSelect`, `TargetFields`, `FormatFields`, `TextField`, `ResultPane`, `ShotView` |
| Hooks | `useScreenshotForm`, `useCapture`, `useDevices`, `useFormContext` (context with the form and the device list; `ToolPage` provides it) |
| API client | `api/screenshot.ts` |
| Lib | `form.ts`, `buildRequest.ts`, `result.ts` |
| Styles | `styles/tool.css`, classes prefixed `screenshot-` |
