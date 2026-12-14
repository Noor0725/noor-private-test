const { existsSync } = require('node:fs');
const engine = process.env.BROWSER || 'chromium';
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/';

function launchBrowser(name = engine) {
  const api = process.env.PLAYWRIGHT_MODULE
    ? require(process.env.PLAYWRIGHT_MODULE)
    : require('playwright-core');
  const channel = process.env.BROWSER_CHANNEL || undefined;
  let executablePath = process.env.BROWSER_EXECUTABLE || undefined;
  if (name === 'chromium' && !channel && !executablePath) {
    const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    executablePath =
      process.env.CHROME_BIN ||
      (process.platform === 'darwin' && existsSync(macChrome) ? macChrome : undefined);
  }
  return api[name].launch({ channel, executablePath, headless: true });
}

// Playwright serializes these functions into a fresh document on each navigation.
function alignTrack(track) {
  scrollBy({ top: track.getBoundingClientRect().top + 0.5, behavior: 'instant' });
}
function workflowOpened() {
  return document.querySelector('#workflow-case-dialog[open]')?.dataset.phase === 'open';
}
function workflowReturned() {
  return !document.querySelector('#workflow-case-dialog[open]') && location.hash === '#/workflows';
}
function chapterRestored() {
  return !document.documentElement.dataset.detailPage && !document.documentElement.dataset.pageTransition;
}
module.exports = {
  base,
  engine,
  launchBrowser,
  alignTrack,
  workflowOpened,
  workflowReturned,
  chapterRestored,
};
