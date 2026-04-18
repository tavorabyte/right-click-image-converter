// =============================================================================
// background.js — Service Worker
//
// Flow on right-click:
//   1. Get image URL: from info.srcUrl (Chrome's detection), or by asking the
//      content script what it found under the cursor (overlay/link fallback).
//   2. Convert via offscreen document fetch + canvas (primary path).
//   3. Convert via injected canvas in the page (CORS fallback).
//   4. Fetch via content script with session cookies (authenticated CDN fallback).
//   5. Direct download as last resort (no conversion).
//   Each step saves via chrome.downloads and returns on success.
// =============================================================================

const DEFAULTS = { saveAs: false, forceMenu: true, showOnLinks: false };

// On install: write defaults (won't overwrite existing values) then build menus
chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(DEFAULTS);
  const missing = {};
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (!(k in current)) missing[k] = v;
  }
  if (Object.keys(missing).length) await chrome.storage.local.set(missing);
  await rebuildContextMenus();
});

// Rebuild menus when the "show on links" setting changes
chrome.storage.onChanged.addListener((changes) => {
  if ('showOnLinks' in changes) rebuildContextMenus();
});

// Top-level: must be registered here so it survives SW sleep/wake cycles
chrome.contextMenus.onClicked.addListener(handleClick);

// -----------------------------------------------------------------------------
// Context menu construction
// -----------------------------------------------------------------------------

async function rebuildContextMenus() {
  const { showOnLinks } = await chrome.storage.local.get({ showOnLinks: false });
  const contexts = showOnLinks ? ['image', 'link'] : ['image'];

  await chrome.contextMenus.removeAll();

  chrome.contextMenus.create({ id: 'ric-parent', title: 'Convert && Save Image\u2026', contexts });
  for (const fmt of ['PNG', 'JPG', 'WebP']) {
    chrome.contextMenus.create({
      id: `ric-${fmt.toLowerCase()}`,
      parentId: 'ric-parent',
      title: fmt,
      contexts
    });
  }
}

// -----------------------------------------------------------------------------
// Main click handler
// -----------------------------------------------------------------------------

async function handleClick(info, tab) {
  const FORMAT_IDS = { 'ric-png': 'png', 'ric-jpg': 'jpg', 'ric-webp': 'webp' };
  const format = FORMAT_IDS[info.menuItemId];
  if (!format) return;

  const { saveAs } = await chrome.storage.local.get({ saveAs: false });

  // --- Step 1: resolve the image URL ---
  // info.srcUrl is populated by Chrome when it detects image context.
  // For link context (showOnLinks mode) or overlays, ask the content script.
  let srcUrl = info.srcUrl || null;

  if (!srcUrl && tab?.id) {
    try {
      const response = await chrome.tabs.sendMessage(
        tab.id,
        { action: 'getDetectedImage' },
        { frameId: info.frameId ?? 0 }
      );
      srcUrl = response?.url || null;
    } catch (e) {
      console.warn('[RIC] Content script query failed:', e.message);
    }
  }

  if (!srcUrl) {
    console.warn('[RIC] No image URL found — nothing to do.');
    return;
  }

  // SVG and data URLs: pass straight to downloads without conversion
  if (isSvg(srcUrl) || srcUrl.startsWith('data:')) {
    await chrome.downloads.download({ url: srcUrl, saveAs });
    return;
  }

  const filename = buildFilename(srcUrl, format);

  // --- Step 2: offscreen document fetch + canvas (primary) ---
  try {
    await ensureOffscreenDocument();
    const result = await chrome.runtime.sendMessage({ action: 'convert', srcUrl, format });
    if (result?.success) {
      await chrome.downloads.download({ url: result.dataUrl, filename, saveAs });
      return;
    }
    console.warn('[RIC] Offscreen failed:', result?.error);
  } catch (e) {
    console.warn('[RIC] Offscreen threw:', e.message);
  }

  // --- Step 3: content script canvas (CORS fallback) ---
  if (tab?.id) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
        func: contentScriptConvert,
        args: [srcUrl, format]
      });
      const result = results?.[0]?.result;
      if (result?.success) {
        await chrome.downloads.download({ url: result.dataUrl, filename, saveAs });
        return;
      }
      console.warn('[RIC] Canvas fallback failed:', result?.error);
    } catch (e) {
      console.warn('[RIC] Canvas fallback threw:', e.message);
    }
  }

  // --- Step 4: content script cookie-aware fetch (authenticated CDN fallback, e.g. LinkedIn) ---
  // Tried after canvas because credentials:include can poison the CORS cache on open CDNs
  // (e.g. BBC, Unsplash use Access-Control-Allow-Origin: * which is incompatible with credentials).
  // Content scripts carry the page's session cookies, so this works for login-gated CDNs.
  if (tab?.id) {
    try {
      const response = await chrome.tabs.sendMessage(
        tab.id,
        { action: 'fetchAsDataUrl', url: srcUrl },
        { frameId: info.frameId ?? 0 }
      );
      if (response?.success) {
        await chrome.downloads.download({ url: response.dataUrl, filename, saveAs });
        return;
      }
      console.warn('[RIC] Content script fetch failed:', response?.error);
    } catch (e) {
      console.warn('[RIC] Content script fetch threw:', e.message);
    }
  }

  // --- Step 5: direct download (last resort, no conversion) ---
  console.warn('[RIC] All conversion methods failed — direct download.');
  await chrome.downloads.download({ url: srcUrl, saveAs });
}

// -----------------------------------------------------------------------------
// Injected canvas converter — MUST be self-contained (no external references)
// -----------------------------------------------------------------------------

function contentScriptConvert(srcUrl, format) {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width  = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (format === 'jpg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);
        const mimeType = format === 'jpg' ? 'image/jpeg' : `image/${format}`;
        resolve({ success: true, dataUrl: canvas.toDataURL(mimeType, 0.92) });
      } catch (e) {
        resolve({ success: false, error: e.message });
      }
    };
    img.onerror = () => resolve({ success: false, error: 'Load failed with crossOrigin=anonymous' });
    img.src = srcUrl;
  });
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

async function ensureOffscreenDocument() {
  const existing = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (existing.length > 0) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['BLOBS'],
    justification: 'Convert images to PNG/JPG/WebP using the Canvas API'
  });
}

function isSvg(url) {
  try { return new URL(url).pathname.toLowerCase().endsWith('.svg'); }
  catch { return url.toLowerCase().includes('.svg'); }
}

function buildFilename(srcUrl, format) {
  try {
    const pathname = new URL(srcUrl).pathname;
    const basename = pathname.split('/').filter(Boolean).pop() || 'image';
    const stem = basename.replace(/\.[^.]+$/, '') || 'image';
    // Strip characters invalid on Windows, Mac, or Linux
    const safe = stem.replace(/[\\/:*?"<>|]/g, '_').replace(/[\x00-\x1f]/g, '').slice(0, 100) || 'image';
    return `${safe}.${format}`;
  } catch {
    return `image.${format}`;
  }
}
