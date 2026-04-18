# Privacy Policy — Right-Click Image Converter

**Last updated: April 2026**

## What this extension does

Right-Click Image Converter adds a right-click menu to Chrome that lets you save web images as PNG, JPG, or WebP. All processing happens locally in your browser using the Canvas API.

## Data collection

This extension collects **no data**. It does not:

- Track your browsing activity
- Send any data to external servers
- Use analytics or telemetry
- Store any information beyond your local settings preferences

## Permissions explained

**`host_permissions: <all_urls>`** — This allows the extension to fetch images from any website you visit. It is required because images can be hosted on any domain. The extension only activates when you explicitly right-click an image — it does not passively monitor, read, or interact with pages you visit.

**`scripting`** — Used as a fallback to run a small canvas-based image conversion script on the current page when the primary method fails due to CORS restrictions. No page content is read or transmitted.

**`storage`** — Used to save your settings preferences (e.g. whether to show a Save As dialog) locally in your browser. This data never leaves your device.

## Contact

For questions or concerns, open an issue at https://github.com/tavorabyte/right-click-image-converter
