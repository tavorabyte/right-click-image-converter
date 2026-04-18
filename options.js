const DEFAULTS = { saveAs: false, forceMenu: true, showOnLinks: false };
const KEYS     = Object.keys(DEFAULTS);

// Populate toggles from storage on load
chrome.storage.local.get(DEFAULTS, (stored) => {
  for (const key of KEYS) {
    const el = document.getElementById(key);
    if (el) el.checked = !!stored[key];
  }
});

// Save each toggle on change and flash the saved indicator
for (const key of KEYS) {
  const el = document.getElementById(key);
  if (!el) continue;
  el.addEventListener('change', () => {
    chrome.storage.local.set({ [key]: el.checked }, flashSaved);
  });
}

function flashSaved() {
  const bar = document.getElementById('savedBar');
  bar.classList.add('visible');
  clearTimeout(flashSaved._t);
  flashSaved._t = setTimeout(() => bar.classList.remove('visible'), 1800);
}
