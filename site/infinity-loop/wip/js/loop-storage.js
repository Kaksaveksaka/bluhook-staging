export const LOOP_PROGRESS_KEY = 'bluhook-infinity-loop-v1';

export const loopDefaults = () => ({
  level: 1,
  completed: {},
  board: null,
  sound: true,
  vibration: true,
  theme: 'paper',
  reducedMotion: false
});

function sanitizeLoopBoard(board) {
  if (!board || typeof board !== 'object') return null;
  if (!Number.isInteger(board.level) || board.level < 1 || board.level > 999999) return null;
  if (!Array.isArray(board.rots) || !board.rots.every(r => Number.isInteger(r) && r >= 0 && r <= 3)) return null;
  const lockedIds = Array.isArray(board.lockedIds)
    ? [...new Set(board.lockedIds.filter(id => Number.isInteger(id) && id >= 0))]
    : [];
  const hints = Number.isInteger(board.hints) && board.hints >= 0 ? board.hints : 3;
  const moves = Number.isInteger(board.moves) && board.moves >= 0 ? board.moves : 0;
  return {
    level: board.level,
    rots: board.rots,
    lockedIds,
    hints,
    moves
  };
}

export function loadLoopProgress(storage, storageKey = LOOP_PROGRESS_KEY) {
  try {
    storage ??= globalThis.localStorage;
    const saved = JSON.parse(storage.getItem(storageKey));
    if (!saved || typeof saved !== 'object') return loopDefaults();
    const completed = {};
    for (const [level, score] of Object.entries(saved.completed ?? {})) {
      if (/^[1-9]\d*$/.test(level) && Number(level) <= 999999 && Number.isInteger(score) && score >= 1 && score <= 3) {
        completed[level] = score;
      }
    }
    const theme = saved.theme === 'zen-dark' ? 'zen-dark' : 'paper';
    return {
      ...loopDefaults(),
      completed,
      level: Number.isInteger(saved.level) && saved.level > 0 && saved.level <= 999999 ? saved.level : 1,
      board: sanitizeLoopBoard(saved.board),
      sound: typeof saved.sound === 'boolean' ? saved.sound : true,
      vibration: typeof saved.vibration === 'boolean' ? saved.vibration : true,
      theme,
      reducedMotion: typeof saved.reducedMotion === 'boolean' ? saved.reducedMotion : false
    };
  } catch {
    return loopDefaults();
  }
}

export function saveLoopProgress(progress, storage, storageKey = LOOP_PROGRESS_KEY) {
  try {
    storage ??= globalThis.localStorage;
    storage.setItem(storageKey, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
