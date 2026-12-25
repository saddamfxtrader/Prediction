const none = () => false;
export const RULES = {
  today: { back: {}, turn: none },
  M1: { back: { M1: 1 }, turn: none },
  'M1+M5': { back: { M1: 1, M5: 1 }, split: true, turn: none },
  'half M5': { back: { M1: 1, M5: 0.5 }, split: true, turn: none },
  // a turn: M15's own external structure broken against the trend
  'turn M15 E': { back: { M1: 1, M5: 1 }, split: true, turn: (f, G, { ext }) => ext('M15')?.side === -G },
  // a turn: M15's newest break is against it
  'turn M15 last': { back: { M1: 1, M5: 1 }, split: true, turn: (f, G, { last }) => last('M15')?.side === -G },
  // a turn: M5's Main has gone against it
  'turn M5 Main': { back: { M1: 1, M5: 1 }, split: true, turn: (f, G) => f.trend.M5?.main.side === -G },
  'turn M5 Main + M15 last': { back: { M1: 1, M5: 1 }, split: true, turn: (f, G, { last }) => f.trend.M5?.main.side === -G || last('M15')?.side === -G },
  'A': { back: { M1: 1, M5: 1 }, split: true, turn: none },
  'A+pattern': { back: { M1: 1, M5: 1, PATTERN: 1 }, split: true, turn: none },
  'A+pattern+five': { back: { M1: 1, M5: 1, PATTERN: 1, '5 MIN': 1 }, split: true, turn: none },
  'A+late .8': { back: { M1: 1, M5: 1 }, split: true, late: 0.8, turn: none },
  'A+late .6': { back: { M1: 1, M5: 1 }, split: true, late: 0.6, turn: none },
  'A half at M15 E': { back: { M1: 1, M5: 1 }, split: true, kept: 0.5, turn: (f, G, { ext }) => ext('M15')?.side === -G },
  NEW: { back: { M1: 1, M5: 1, PATTERN: 1 }, split: true, late: 0.8, turn: none },
};
