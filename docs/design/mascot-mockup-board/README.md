# Relly Mascot Mockup Board

Interactive browser tool for testing Relly mascot placements directly on real app screenshots before writing component code. It reads live assets directly from `docs/screenshots/pages/` and `public/mascot-svg/` using [`config.json`](config.json), so there is no build step and no duplicate image files.

## Running Locally

From the repository root, run:

```bash
npm run mockup-board
```

Then open:

```text
http://localhost:4173/docs/design/mascot-mockup-board/
```

(Opening `http://localhost:4173/` also redirects straight to the board.)

You can also point to an alternate config file via query string:

```text
http://localhost:4173/docs/design/mascot-mockup-board/?config=./my-experiment.json
```

## Features

- **Desktop / Mobile toggle** in the top bar switches between desktop (`docs/screenshots/pages/*.webp`) and mobile (`docs/screenshots/pages/mobile/*.webp`, `390 × 844`) captures, with independent placements per viewport plus a **Clone Desktop Poses to Mobile** button.
- **Drag & drop** mascots anywhere on a screenshot (`x%`, `y%` coordinates update live).
- **Pose picker** for every SVG listed in `config.json` (`public/mascot-svg/*.svg`).
- **Size presets** matching `RellyMascot` (`xs` 48px, `sm` 80px, `md` 112px, `lg` 144px, `xl` 176px) plus custom slider, rotation, and horizontal flip.
- **Before / After toggle** (click the button or press `Space`).
- **Save `config.json`** to download your updated placements and commit them back to `docs/design/mascot-mockup-board/config.json`.
- **Copy Markdown** to copy a structured placement spec for implementation or GitHub issues.

## Configuring for Future Pages or Mascot Poses

Edit [`config.json`](config.json):

- **Add a new mascot pose:** Drop `<pose>.svg` into `public/mascot-svg/` and add `"<pose>"` to `"poses"`.
- **Add a new page:** Save its screenshot in `docs/screenshots/pages/<id>.webp` and add an entry to `"pages"`:

```json
{
  "id": "34-new-page",
  "group": "Group & Sessions",
  "title": "New Page",
  "route": "/g/[groupId]/new-page",
  "alreadyHasMascot": false,
  "note": "Optional context shown above the screenshot",
  "placements": []
}
```

- **Override a single screenshot path:** Add `"screenshot": "../../screenshots/mobile-scoring.webp"` on any page entry.
- **Change default folders or extensions:** Update `screenshotsBasePath`, `screenshotExtension`, `mascotsBasePath`, or `mascotExtension` at the top of `config.json`.
