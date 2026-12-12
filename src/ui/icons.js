// Hand-written inline SVG icons (stroke style, drawn on a 24×24 grid). No external assets.
// The trading sessions' icons (src/session/tradingSessions.js): Asia, London, New York,
// the London–NY overlap, off-session (quiet) and the weekend.
const PATHS = {
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  breakUp: '<path d="M3 11h6M15 11h6M12 21V3M7 8l5-5 5 5"/>',
  wave: '<path d="M2 12c2-8 5-8 7 0s5 8 7 0 4-6 6-2"/>',
  flame: '<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-1.5-2-1.5-3C7 10 6 12.5 6 15a6 6 0 0 0 6 6z"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
};

export const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;
