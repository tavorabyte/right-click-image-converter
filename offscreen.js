// =============================================================================
// offscreen.js — runs inside offscreen.html
//
// This document exists solely to give us access to the Canvas API, which
// Service Workers cannot use. It listens for 'convert' messages from the
// Service Worker, fetches the image, draws it to a canvas, and returns the
// result as a base64 data URL.
// =============================================================================

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action !== 'convert') return;

  convertImage(message.srcUrl, message.format)
    .then(dataUrl => sendResponse({ success: true, dataUrl }))
    .catch(err  => sendResponse({ success: false, error: err.message }));

  // Return true to tell Chrome we'll call sendResponse asynchronously
  return true;
});


// -----------------------------------------------------------------------------
// convertImage
//
// Fetches the image at srcUrl, draws it to a canvas, and exports it in the
// requested format as a base64 data URL.
//
// Throws if:
//   - The fetch fails (e.g. network error or CORS rejection)
//   - The image cannot be decoded
//   - Canvas export fails
// -----------------------------------------------------------------------------

async function convertImage(srcUrl, format) {
  // Fetch the image. This will throw if the server doesn't allow CORS from
  // this extension's null origin. That error is caught by the caller and
  // triggers the content-script fallback.
  const response = await fetch(srcUrl);
  if (!response.ok) {
    throw new Error(`Server returned ${response.status} ${response.statusText}`);
  }

  const blob = await response.blob();

  // Convert the blob into an img element so we can draw it onto a canvas
  const objectUrl = URL.createObjectURL(blob);
  const img = await loadImage(objectUrl);
  URL.revokeObjectURL(objectUrl);  // Free memory immediately after use

  // Draw to canvas
  const canvas = document.createElement('canvas');
  canvas.width  = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');

  // Fill with white before drawing — prevents black/dark background when a
  // transparent PNG is exported as JPG (which has no transparency support)
  if (format === 'jpg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.drawImage(img, 0, 0);

  const mimeType = format === 'jpg' ? 'image/jpeg' : `image/${format}`;
  return canvas.toDataURL(mimeType, 0.92);  // 0.92 = high quality, reasonable size
}


// -----------------------------------------------------------------------------
// loadImage — wraps HTMLImageElement load in a Promise
// -----------------------------------------------------------------------------

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image blob'));
    img.src = src;
  });
}
