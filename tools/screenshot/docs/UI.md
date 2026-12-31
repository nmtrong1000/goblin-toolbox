# Screenshot: UI design

How the tool's UI remote looks and behaves. Shared visual rules are in [DESIGN.md](../../../docs/design/DESIGN.md); code layout follows [UI_CONVENTIONS.md](../../../docs/conventions/UI_CONVENTIONS.md). The request and the error codes are in [openapi.yaml](./openapi.yaml).

## Layout

The tool looks like a browser window.

| Area | Desktop | Mobile |
|---|---|---|
| Address bar | Page URL and **Capture** | **Capture** shows only its icon |
| Settings bar | Device and Format in one row, with a gear for more options | Two rows |
| Footer of the result | Like the footer of Mock Data: message or sizes on the left, **Download** on the right. It is always there with the same height, so nothing moves after a capture | The same |
| Body | Capture mode (left) and the stage with the device (right) | One column (≤ 900 px), the four choices in a row |

## Form

- **Page URL.** A URL without a scheme gets `https://`. Enter captures.
- **Device:** Desktop / Tablet / Mobile / Custom size, and **More devices**: a button that opens a searchable list with the names and sizes from the API. The search looks in the name and the size; arrow keys, Enter and Esc work. The list loads when the tool opens; when that fails, opening it tries again. **Custom size** shows Width, Height and Scale.
- **Capture mode:** First screen / Full page / One element (CSS selector) / Custom area (X, Y, Width, Height), each with a small picture that marks the captured part.
- **Format:** PNG / JPEG / WebP. The default is WebP, because a PNG is much larger, so a long page needs more parts. The API default stays PNG.
- **More options** (gear), closed at first: **Extra wait (ms)** and **Quality (1–100)**, which is disabled for PNG, because a PNG has no quality, and is then not sent. It stays open while a field in it is wrong.
- A wrong URL only turns the address bar red; its message is for screen readers.
- Any other field shows its message after the user leaves it or selects **Capture**. The body is checked with the shared Zod schema.
- Only the fields that the choices need are sent.

## Result

- Before the first capture: a frame in the shape of the chosen device with a drawing of a page. The part that will be captured is marked, and for a full page an arrow says that it goes on below; the frame has the same size for every choice; a custom area shows at its place, as far as it is on the first screen. The footer shows the size of the screen.
- While capturing: the button says so, and the frame shows a message with a progress bar over the drawing. The bar only moves until the first part is there, then it shows how much of the page is done. A new capture cancels the one that runs.
- After: the footer shows the pixel size, byte size and **Download** (named after the site and the time of the capture, for example `en.wikipedia.org-20260105-090703.webp`), and the image is on the stage, in the frame of the device it was taken on. The frame is as high as the image, at most 1000 px; a longer image scrolls inside it. The image is shown at its size on the device, not at its pixel size. Changing the form does not change this file.
- The footer says the page may not be complete when `x-page-ready` is `false`.
- After a First screen or Full page image, **Custom area** draws the area on that image while the width of the chosen device is the same.
- `prefers-reduced-motion` turns off the moving progress bar, the flash and the size change of the frame.
- A long page comes in parts. The drawing stays until all parts are there, the message says the part, for example "part 2 of 5", and the footer has **Stop**. The total is an estimate from the height of the parts so far. Then all parts show at once, joined without a gap. A failed part is tried once more. After Stop, an error or 30 parts the captured parts stay, and the footer says how much of the page they are. Several parts download as one ZIP with numbered images.
- After an error in the first part the drawing comes back, and the footer shows a translated message for the `code`.

## Code layout

| Layer | Files |
|---|---|
| Page | `pages/ToolPage.tsx` |
| Components | `CaptureForm`, `AddressBar`, `SettingsBar`, `DevicePicker`, `DeviceSearch`, `SizeFields`, `MoreOptions`, `TargetPicker`, `TargetPicture`, `TargetFields`, `TextField`, `ResultPane`, `DeviceFrame`, `PagePreview`, `AreaBox`, `ShotImage`, `ResultFooter` |
| Hooks | `useScreenshotForm`, `useCapture`, `useDevices`, `useFormContext` (context with the form and the device list; `ToolPage` provides it) |
| API client | `api/screenshot.ts` |
| Lib | `form.ts`, `buildRequest.ts`, `screen.ts`, `filterDevices.ts`, `measureImage.ts`, `saveShot.ts`, `result.ts` |
| Styles | `styles/tool.css`, classes prefixed `screenshot-` |
