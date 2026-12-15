// AUTO-SYNCED from packages/puzzle-engine/storage.js — edit the source in packages/ and run "npm run sync".
const STORAGE_KEY = 'bluhook-arrow-escape-v1';
export const ZIP_PROGRESS_KEY = 'bluhook-unzip-it-v1';
export const SNAKE_PROGRESS_KEY = 'bluhook-snake-jam-v1';
export const defaults = () => ({level:1,completed:{},board:null,hints:3,hintHalf:0,sound:true,vibration:true,guides:false,reducedMotion:false});
function sanitizeBoard(board){
  if(!board||typeof board!=='object'||!Number.isInteger(board.level)||board.level<1||board.level>999999)return null;
  if(!Array.isArray(board.clearedIds)||!board.clearedIds.every(id=>Number.isInteger(id)&&id>=0))return null;
  if(!Number.isInteger(board.hearts)||board.hearts<1||board.hearts>3)return null;
  if(!Number.isInteger(board.mistakes)||board.mistakes<0)return null;
  if(!Number.isInteger(board.hints)||board.hints<0)return null;
  const cleaned={level:board.level,clearedIds:[...new Set(board.clearedIds)],hearts:board.hearts,mistakes:board.mistakes,hints:board.hints};
  if(Number.isInteger(board.deletes)&&board.deletes>=0)cleaned.deletes=board.deletes;
  if(Number.isInteger(board.undos)&&board.undos>=0)cleaned.undos=board.undos;
  if(Number.isInteger(board.revives)&&board.revives>=0)cleaned.revives=board.revives;
  if(typeof board.extraSlot==='boolean')cleaned.extraSlot=board.extraSlot;
  if(Number.isInteger(board.openingRevision))cleaned.openingRevision=board.openingRevision;
  if(Array.isArray(board.tray))cleaned.tray=board.tray.filter(entry=>entry&&typeof entry==='object'&&
    Number.isInteger(entry.id)&&entry.id>=0&&Number.isInteger(entry.color)&&entry.color>=0).slice(0,6).map(entry=>({id:entry.id,color:entry.color}));
  if(Array.isArray(board.pulls))cleaned.pulls=board.pulls.filter(entry=>Array.isArray(entry)&&
    (entry.length===2||entry.length===3&&typeof entry[2]==='string')&&
    Number.isSafeInteger(entry[0])&&entry[0]>=0&&Number.isFinite(entry[1])&&entry[1]>0);
  return cleaned;
}
export function loadProgress(storage, storageKey=STORAGE_KEY) {
  try {
    storage??=globalThis.localStorage;
    const saved = JSON.parse(storage.getItem(storageKey));
    if (!saved || typeof saved!=='object') return defaults();
    const completed={};
    for (const [level,score] of Object.entries(saved.completed??{})) {
      if (/^[1-9]\d*$/.test(level)&&Number(level)<=999999&&Number.isInteger(score)&&score>=1&&score<=3) completed[level]=score;
    }
    const board = sanitizeBoard(saved.board);
    const hints = Number.isInteger(saved.hints) && saved.hints >= 0 ? Math.min(3, saved.hints)
      : (board ? Math.min(3, board.hints) : 3);
    const hintHalf = hints >= 3 ? 0 : (saved.hintHalf === 1 || saved.hintHalf === true ? 1 : 0);
    return {...defaults(),completed,
      level:Number.isInteger(saved.level)&&saved.level>0&&saved.level<=999999?saved.level:1,
      ...(Number.isInteger(saved.unlocked)&&saved.unlocked>0&&saved.unlocked<=999999?{unlocked:saved.unlocked}:{}),
      ...(Number.isInteger(saved.rewardedThrough)&&saved.rewardedThrough>0&&saved.rewardedThrough<=999999?{rewardedThrough:saved.rewardedThrough}:{}),
      board,
      hints,
      hintHalf,
      sound:typeof saved.sound==='boolean'?saved.sound:true,
      vibration:typeof saved.vibration==='boolean'?saved.vibration:true,
      guides:typeof saved.guides==='boolean'?saved.guides:false,
      reducedMotion:typeof saved.reducedMotion==='boolean'?saved.reducedMotion:false,
    };
  } catch { return defaults(); }
}
export function saveProgress(progress,storage,storageKey=STORAGE_KEY) {
  const serialized=JSON.stringify(progress);
  const syncCloud=!storage;
  let saved=false;
  try { storage??=globalThis.localStorage; storage.setItem(storageKey,serialized); saved=true; }
  catch { if (!syncCloud) return false; }
  if(syncCloud){
    try { if(globalThis.__bluhookCloudStorage?.setItem){ globalThis.__bluhookCloudStorage.setItem(storageKey,serialized); saved=true; } } catch {}
  }
  return saved;
}
