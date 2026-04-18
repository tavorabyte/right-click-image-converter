// =============================================================================
// content.js — injected at document_start into every page (all frames)
//
// Responsibilities:
//   1. Detect the real image under the cursor on right-click, even through
//      transparent overlays, using document.elementsFromPoint() (plural).
//   2. Bypass right-click blockers (Force Mode): Shift+right-click fires
//      stopImmediatePropagation at window capture so the page's own listener
//      never sees the event. Normal detection uses document capture.
//   3. Answer the service worker's "what image did you find?" query.
// =============================================================================

// Settings cached synchronously so event handlers can read them without async
let settings = { forceMenu: true, showOnLinks: false };

chrome.storage.local.get(settings, (stored) => Object.assign(settings, stored));

chrome.storage.onChanged.addListener((changes) => {
  for (const [key, { newValue }] of Object.entries(changes)) {
    if (key in settings) settings[key] = newValue;
  }
});

// Last image URL detected under the cursor — read by the SW on menu click
let detectedImageUrl = null;

// --- Listener 1: window capture — Force Mode only ---
// Must be on window (the very start of the event chain) to fire before page
// scripts that block right-clicks at window level (e.g. 500px).
// Note: stopImmediatePropagation here also blocks document capture, so
// detection must happen in this listener when Force Mode fires.
window.addEventListener('contextmenu', (event) => {
  if (event.shiftKey && settings.forceMenu) {
    event.stopImmediatePropagation();
    detectedImageUrl = findImageAtPoint(event.clientX, event.clientY);
  }
}, true);

// --- Listener 2: document capture — normal detection ---
// Handles all right-clicks not consumed by Force Mode above.
document.addEventListener('contextmenu', (event) => {
  detectedImageUrl = findImageAtPoint(event.clientX, event.clientY);
}, true);

// -----------------------------------------------------------------------------
// findImageAtPoint — walks all elements at (x, y) top-to-bottom
// -----------------------------------------------------------------------------

function findImageAtPoint(x, y) {
  const elements = document.elementsFromPoint(x, y);

  for (const el of elements) {
    // Standard <img> tag.
    // Prefer currentSrc (what the browser actually loaded — best pick from srcset)
    // over src (which may be a low-res placeholder when srcset is in use).
    if (el.tagName === 'IMG') {
      const src = el.currentSrc || el.src;
      if (src && !src.startsWith('data:')) return src;
    }

    // <picture> element — use the browser-selected source
    if (el.tagName === 'PICTURE') {
      const img = el.querySelector('img');
      if (img?.currentSrc && !img.currentSrc.startsWith('data:')) return img.currentSrc;
    }

    // CSS background-image (common on Instagram, Pinterest, etc.)
    const bg = getComputedStyle(el).backgroundImage;
    if (bg && bg !== 'none') {
      // backgroundImage may be: url("..."), linear-gradient(...), or a list
      // We only want url() values, and skip data URIs and gradients
      const match = bg.match(/url\(["']?([^"')]+)["']?\)/);
      if (match?.[1] && !match[1].startsWith('data:')) {
        return match[1];
      }
    }
  }

  return null;
}

// -----------------------------------------------------------------------------
// Message bridge — service worker asks "what was under the cursor?"
// -----------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'getDetectedImage') {
    sendResponse({ url: detectedImageUrl });
  }

  // Cookie-aware image fetch: content scripts carry the page's session cookies,
  // so this works on authenticated CDNs (e.g. LinkedIn) where the SW cannot fetch.
  if (message.action === 'fetchAsDataUrl') {
    fetch(message.url, { credentials: 'include' })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.blob();
      })
      .then(blob => {
        const reader = new FileReader();
        reader.onloadend = () => sendResponse({ success: true, dataUrl: reader.result });
        reader.onerror  = () => sendResponse({ success: false, error: 'FileReader failed' });
        reader.readAsDataURL(blob);
      })
      .catch(e => sendResponse({ success: false, error: e.message }));
    return true; // keep the message channel open for the async response
  }
});
