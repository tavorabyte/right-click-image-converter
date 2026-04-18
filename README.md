# Right-Click Image Converter

A Chrome extension that lets you right-click any image on the web and save it instantly as **PNG**, **JPG**, or **WebP**.

No sign-up. No tracking. No nonsense.

---

## Features

- Right-click any image → choose your format → saved to Downloads
- Handles images behind overlays and transparent layers
- **Force Mode** — Shift+right-click to bypass sites that block the right-click menu (e.g. 500px)
- Works on authenticated pages (e.g. LinkedIn) where other extensions fail
- Configurable: save-as dialog, force mode, link image detection

---

## Installation

> Coming soon to the Chrome Web Store.

To install manually from source:

1. Download and unzip this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode** (top-right toggle)
4. Click **Load unpacked** and select the unzipped folder
5. The extension is ready — right-click any image to try it

---

## Settings

Open the extension options page to configure:

| Setting | Default | What it does |
|---|---|---|
| Always show Save As dialog | Off | Prompts you to choose filename/location each time |
| Force menu on restricted sites | On | Enables Shift+right-click to bypass blockers |
| Detect images behind links | Off | Shows the menu on links that wrap images |

---

## How it works

When you right-click and choose a format, the extension:

1. Detects which image you clicked (including images behind overlays or inside links)
2. Fetches the image using the most compatible method available
3. Converts it using the browser's Canvas API
4. Saves the result to your Downloads folder

It only activates on an explicit right-click — it never reads page content passively.

---

## Permissions

| Permission | Why it's needed |
|---|---|
| `contextMenus` | Adds the right-click menu options |
| `downloads` | Saves the converted file |
| `offscreen` | Runs image conversion in a background document |
| `scripting` | Injects a canvas fallback on pages with strict CORS |
| `storage` | Remembers your settings |
| `host_permissions: <all_urls>` | Required to fetch images from any website you visit |

The broad host permission is necessary because images can be hosted on any domain. The extension only acts when you explicitly right-click — it does not monitor or read your browsing activity.

---

## Known limitations

- SVG images are downloaded as-is (no bitmap conversion)
- Instagram images currently fail to download due to strict CDN restrictions — under investigation
- Very large images may take a moment to convert

---

## Privacy

This extension collects no data, makes no external requests of its own, and has no analytics. All processing happens locally in your browser.

See the [Privacy Policy](PRIVACY.md) for full details.

---

## Licence

MIT — see [LICENSE](LICENSE)

Made by [Tavora Byte](https://github.com/tavorabyte)
