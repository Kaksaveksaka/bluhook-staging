const STORAGE_KEY = 'bluhook-arrow-escape-v1';
export const defaults = () => ({level:1,completed:{},board:null,sound:true,vibration:true,guides:false,reducedMotion:false});
function sanitizeBoard(board){
  if(!board||typeof board!=='object'||!Number.isInteger(board.level)||board.level<1||board.level>999999)return null;
  if(!Array.isArray(board.clearedIds)||!board.clearedIds.every(id=>Number.isInteger(id)&&id>=0))return null;
  if(!Number.isInteger(board.hearts)||board.hearts<1||board.hearts>3)return null;
  if(!Number.isInteger(board.mistakes)||board.mistakes<0)return null;
  if(!Number.isInteger(board.hints)||board.hints<0)return null;
  return {level:board.level,clearedIds:[...new Set(board.clearedIds)],hearts:board.hearts,mistakes:board.mistakes,hints:board.hints};
}
export function loadProgress(storage) {
  try {
    storage??=globalThis.localStorage;
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (!saved || typeof saved!=='object') return defaults();
    const completed={};
    for (const [level,score] of Object.entries(saved.completed??{})) {
      if (/^[1-9]\d*$/.test(level)&&Number(level)<=999999&&Number.isInteger(score)&&score>=1&&score<=3) completed[level]=score;
    }
    return {...defaults(),completed,
      level:Number.isInteger(saved.level)&&saved.level>0&&saved.level<=999999?saved.level:1,
      board:sanitizeBoard(saved.board),
      sound:typeof saved.sound==='boolean'?saved.sound:true,
      vibration:typeof saved.vibration==='boolean'?saved.vibration:true,
      guides:typeof saved.guides==='boolean'?saved.guides:false,
      reducedMotion:typeof saved.reducedMotion==='boolean'?saved.reducedMotion:false,
    };
  } catch { return defaults(); }
}
export function saveProgress(progress,storage) {
  try { storage??=globalThis.localStorage; storage.setItem(STORAGE_KEY,JSON.stringify(progress)); return true; }
  catch { return false; }
}
