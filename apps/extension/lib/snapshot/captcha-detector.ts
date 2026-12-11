// Detects 1688's slider captcha (the "drag until the picture matches" popup).
// We NEVER solve or bypass it: detection only pauses the loop so the user drags the slider
// by hand (docs/engineering/SECURITY.md: stop on captcha).
//
// The hints below are best-effort guesses of Alibaba's widget names. The loop's 30 s capture
// timeout (snapshot-config.ts) is the real safety net, so a wrong guess only delays the pause.
// After seeing the real popup in DevTools, replace the guesses with the actual selectors.
const CAPTCHA_URL_HINTS = ["_____tmd_____", "x5secdata", "/punish", "captcha"];
const CAPTCHA_SELECTORS = [
  "#baxia-dialog-content",
  ".baxia-dialog-mask",
  "#nocaptcha",
  ".nc-container",
  "#nc_1_wrapper",
  "iframe[src*='punish']",
];

/** `hasSelector` is injected so this stays testable without a DOM. */
export function looksLikeCaptcha(url: string, hasSelector: (selector: string) => boolean): boolean {
  const lower = url.toLowerCase();
  return CAPTCHA_URL_HINTS.some((h) => lower.includes(h)) || CAPTCHA_SELECTORS.some(hasSelector);
}

/** Polls the page and calls `onDetected` each time the captcha appears (not on every tick). */
export function watchCaptcha(onDetected: () => void, pollMs: number, watchMs: number): void {
  let shown = false;
  const timer = setInterval(() => {
    const now = looksLikeCaptcha(location.href, (s) => document.querySelector(s) !== null);
    if (now && !shown) onDetected();
    shown = now;
  }, pollMs);
  setTimeout(() => clearInterval(timer), watchMs);
}
