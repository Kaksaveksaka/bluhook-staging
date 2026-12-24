// AUTO-SYNCED from packages/puzzle-engine/engine.js — edit the source in packages/ and run "npm run sync".
export const DIRECTIONS = [[0,-1],[1,0],[0,1],[-1,0]];
export const key = ([x,y]) => `${x},${y}`;
export const direction = arrow => {
  const head = arrow.cells.at(-1), before = arrow.cells.at(-2);
  return [head[0]-before[0],head[1]-before[1]];
};

export function occupancyFor(arrows){
  const occupied=new Map();
  for(const arrow of arrows)for(const cell of arrow.cells)occupied.set(key(cell),arrow.id);
  return occupied;
}
export function blockerFor(arrow, arrows, cols, rows, occupied=occupancyFor(arrows)) {
  const [dx,dy] = direction(arrow);
  let [x,y] = arrow.cells.at(-1);
  for (x+=dx,y+=dy; x>=0 && y>=0 && x<cols && y<rows; x+=dx,y+=dy) {
    const id=occupied.get(`${x},${y}`);
    if(id!==undefined&&id!==arrow.id)return id;
  }
  return null;
}
export const availableArrows = (arrows,cols,rows) => {
  const occupied=occupancyFor(arrows);
  return arrows.filter(a=>blockerFor(a,arrows,cols,rows,occupied)===null);
};

export function solveLevel(level) {
  let remaining = [...level.arrows];
  const order = [];
  while (remaining.length) {
    const free = availableArrows(remaining,level.cols,level.rows);
    if (!free.length) return null;
    order.push(...free.map(a=>a.id));
    const ids = new Set(free.map(a=>a.id));
    remaining = remaining.filter(a=>!ids.has(a.id));
  }
  return order;
}

export class PuzzleState {
  constructor(level) {
    this.level = level;
    this.remaining = [...level.arrows];
    this.history = [];
    this.hearts = 3;
    this.mistakes = 0;
    this.hints = 3;
    this.lastHintId = null;
  }
  get cleared() { return this.level.arrows.length-this.remaining.length; }
  get won() { return this.remaining.length===0; }
  get lost() { return this.hearts===0; }
  blocker(id) {
    const arrow = this.remaining.find(piece=>piece.id===id);
    return arrow ? blockerFor(arrow,this.remaining,this.level.cols,this.level.rows) : null;
  }
  available() {
    return availableArrows(this.remaining,this.level.cols,this.level.rows);
  }
  attempt(id) {
    if (this.lost || this.won) return {type:'finished'};
    const arrow = this.remaining.find(a=>a.id===id);
    if (!arrow) return {type:'missing'};
    const blocker = this.blocker(id);
    if (blocker !== null) {
      this.hearts--; this.mistakes++;
      return {type:'blocked',arrow,blocker};
    }
    return this.removePiece(arrow);
  }
  removePiece(arrow) {
    this.history.push(arrow);
    this.remaining = this.remaining.filter(a=>a.id!==arrow.id);
    if (this.lastHintId === arrow.id) this.lastHintId = null;
    return {type:'escaped',arrow};
  }
  undo() {
    if (!this.history.length || this.lost || this.won) return false;
    this.remaining.push(this.history.pop());
    this.lastHintId = null;
    return true;
  }
  hint() {
    if (this.won || this.lost) return null;
    const free = this.available();
    if (!free.length) return null;
    const existing = this.lastHintId !== null ? free.find(a=>a.id===this.lastHintId) : null;
    if (existing) return existing;
    if (!this.hints) return null;
    this.hints--;
    this.lastHintId = free[0].id;
    return free[0];
  }
}
