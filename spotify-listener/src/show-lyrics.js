// Finds the "Lyrics" button and clicks it. The page is a SPA that renders after load, so poll for a while.
const CLICK = `(() => {
  const b = document.querySelector('button[aria-label="Lyrics"]');
  if (!b) return false;
  b.click();
  return true;
})()`;

async function showLyrics(webContents, { timeoutMs = 20000, intervalMs = 500, cancelled = () => false } = {}) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (webContents.isDestroyed() || cancelled()) return false;
    if (await webContents.executeJavaScript(CLICK).catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

module.exports = { showLyrics };
