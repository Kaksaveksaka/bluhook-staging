import {PuzzleState,direction,key,occupancyFor,solveLevel} from './engine.js';
import {choiceTrace} from './analysis.js';

// Mint and apricot are the established Easy and Hard progress colors.
export const ZIPPER_ACCENTS = ['#7ce8a6','#ffb35c'];
const ZIPPER_COLOR_COUNT = 3 + ZIPPER_ACCENTS.length;
const ZIPPER_OPENINGS = {
  2: [
    [0,[[0,0],[0,1],[1,1],[2,1]]],
    [1,[[4,0],[4,1],[4,2],[4,3]]],
    [2,[[2,5],[1,5],[1,4],[0,4]]]
  ],
  3: [
    [0,[[0,2],[1,2],[2,2],[3,2]]],
    [1,[[4,3],[4,2],[4,1]]],
    [2,[[2,5],[2,4],[2,3]]],
    [3,[[5,6],[4,6],[4,5]]],
    [4,[[1,0],[1,1]]]
  ],
  4: [
    [0,[[4,8],[4,7],[4,6]]],
    [2,[[2,0],[2,1],[2,2]]],
    [3,[[8,6],[8,5],[8,4]]],
    [4,[[0,7],[1,7],[2,7]]],
    [5,[[0,1],[0,0]]],
    [13,[[1,5],[2,5],[3,5],[4,5],[5,5],[6,5]]],
    [14,[[1,3],[2,3],[3,3],[4,3],[5,3]]],
    [15,[[7,2],[7,3],[7,4],[7,5],[7,6],[7,7]]]
  ]
};

export function zipperOpeningLevel(level) {
  const paths=ZIPPER_OPENINGS[level.number];
  if(!paths||level.custom||level.openingRevision)return level;
  const cols=level.number===4?9:level.cols,rows=level.number===4?9:level.rows;
  return {...level,cols,rows,openingRevision:1,
    mask:Array.from({length:cols*rows},(_,i)=>[i%cols,Math.floor(i/cols)]),
    arrows:paths.map(([id,cells])=>({id,cells,color:id%3}))};
}

// Keep the authored start and body. Look for a straight section on an upper
// ribbon, so the new tail can cross it at a right angle.
export function zipperLayout(level) {
  const sourceOrder = level.openingRevision && level.number===4
    ? [15,14,13,0,2,3,4,5]
    : solveLevel(level) ?? level.arrows.map(piece => piece.id);
  const byId = new Map(level.arrows.map(piece => [piece.id, piece]));
  const authored = occupancyFor(level.arrows);
  const straight = new Map();
  for (const {cells} of level.arrows) {
    for (let i=1; i<cells.length-1; i++) {
      const [x,y] = cells[i];
      const [from,to] = [cells[i-1],cells[i+1]];
      if (from[0]===x && to[0]===x) straight.set(key(cells[i]),'vertical');
      else if (from[1]===y && to[1]===y) straight.set(key(cells[i]),'horizontal');
    }
  }
  const mask = level.mask ? new Set(level.mask.map(key)) : null;
  const inBoard = ([x,y]) => x>=0 && x<level.cols && y>=0 && y<level.rows && (!mask || mask.has(key([x,y])));
  const nextCell = ([x,y],[dx,dy]) => [x+dx,y+dy];
  const edgeKey = (a,b) => [key(a),key(b)].sort().join('|');
  const reach = level.tutorial ? 3 : level.number>=10 || level.custom ? 7 : 5;
  const crossingLimit = level.tutorial ? 1 : level.number>=15 || level.custom ? 3 : 2;

  function build(order, mode='source') {
    const grows = mode==='grow' || mode==='short-roots';
    const reserved = new Set(), exits = new Set(), placed = new Map();
    const rank = new Map(order.map((id,index)=>[id,index]));
    const loose = new Set();
    const drafts = new Map(order.map(id=>{
      const {cells,color}=byId.get(id);
      return [id,{id,cells,points:cells,color,above:[],contacts:new Map(),bridges:new Map()}];
    }));

    function seek(origin, heading, targetFor, prefix = []) {
      const path = [...prefix];
      const contacts = [];
      const [dx,dy] = heading;
      let cell = origin;
      let best = null;
      while (path.length < reach) {
        const next = nextCell(cell,heading);
        if (exits.has(edgeKey(cell,next))) break;
        cell = next;
        const location = key(cell);
        if (!inBoard(cell) || reserved.has(location) || prefix.some(point=>key(point)===location)) break;
        path.push(cell);
        const owner = authored.get(location);
        if (owner === undefined) continue;

        const target = targetFor(owner);
        if (!target || target.bridges.has(location) || contacts.some(contact=>contact.target===target)) break;
        // Both arms of the existing ribbon must run straight through this cell.
        if (straight.get(location) !== (dx?'vertical':'horizontal')) break;
        const [x,y] = cell;
        const beyond = nextCell(cell,heading);
        const beyondKey = key(beyond);
        const exit = edgeKey(cell,beyond);
        if (exits.has(exit)) break;
        const fullExit = inBoard(beyond) && !authored.has(beyondKey) && !reserved.has(beyondKey) && !path.some(point=>key(point)===beyondKey);
        const end = fullExit ? null : [x+dx*.51,y+dy*.51];
        contacts.push({target,cell,axis:straight.get(location)});
        best = {path:[...path],contacts:[...contacts],exit,beyond:fullExit?beyond:null,end};
        if (contacts.length===crossingLimit) break;
      }
      return best;
    }

    function extensionAtTip(piece, targetFor, score) {
      const head = piece.cells.at(-1);
      const heading = direction(piece);
      const forward = seek(head,heading,targetFor);
      if (forward && (level.tutorial || level.openingRevision)) return forward;
      const [dx,dy] = heading;
      const candidates = forward?[forward]:[];
      const prefix = [];
      let corner = head;
      while (prefix.length < reach) {
        for (const side of [[-dy,dx],[dy,-dx]]) {
          const candidate = seek(corner,side,targetFor,prefix);
          if (candidate) candidates.push(candidate);
        }
        const next = nextCell(corner,heading);
        if (exits.has(edgeKey(corner,next))) break;
        corner = next;
        if (!inBoard(corner) || reserved.has(key(corner)) || authored.has(key(corner))) break;
        prefix.push(corner);
      }
      return candidates.sort((a,b)=>score(b)-score(a) || a.path.length-b.path.length)[0];
    }

    function extensionFor(piece,targetFor,score=extension=>extension.contacts.length) {
      const forward=extensionAtTip(piece,targetFor,score);
      if(!grows)return forward;
      const reverse=extensionAtTip({...piece,cells:piece.cells.toReversed()},targetFor,score);
      if(!reverse || forward && (score(forward)>score(reverse) ||
        score(forward)===score(reverse) && forward.path.length<=reverse.path.length))return forward;
      return {...reverse,reversed:true};
    }

    function connect(lower,upper,cell,axis) {
      upper.bridges.set(key(cell),cell);
      lower.contacts.set(upper.id,{cell,axis});
      lower.above.push(upper.id);
    }

    function extend(layer,extension) {
      const {path,beyond,end,exit,reversed} = extension;
      layer.cells = [...(reversed?layer.cells.toReversed():layer.cells),...path];
      if (beyond) layer.cells.push(beyond);
      layer.points = end ? [...layer.cells,end] : layer.cells;
      path.forEach(cell=>reserved.add(key(cell)));
      if (beyond) reserved.add(key(beyond));
      exits.add(exit);
    }

    function place(id,extension) {
      const layer = drafts.get(id);
      if (extension) {
        extend(layer,extension);
        for (const {target,cell,axis} of extension.contacts) connect(layer,target,cell,axis);
      } else {
        loose.add(layer);
      }
      placed.set(id,layer);
    }

    function cover(upper,targetFor) {
      const extension = extensionFor(byId.get(upper.id),targetFor,route=>
        route.contacts.reduce((value,{target})=>value+byId.get(target.id).cells.length*(target.above.length?0.5:2),0));
      if (!extension) return false;
      extend(upper,extension);
      for (const {target,cell,axis} of extension.contacts) {
        connect(target,upper,cell,axis==='vertical'?'horizontal':'vertical');
      }
      loose.delete(upper);
      return true;
    }

    if (grows) {
      const pending = new Set(order);
      const incoming = new Map(order.map(id=>[id,new Set()]));
      for (const id of pending) {
        const extension = extensionFor(byId.get(id),owner=>owner===id?null:drafts.get(owner));
        for (const {target} of extension?.contacts??[]) incoming.get(target.id).add(id);
      }
      while (pending.size) {
        let chosen, route;
        if (placed.size) {
          for (const id of pending) {
            const layer = drafts.get(id);
            route = layer.above.length ? null : extensionFor(byId.get(id),owner=>placed.get(owner));
            if (route || layer.above.length) {chosen=id;break;}
          }
          if (chosen===undefined) {
            for (const upper of loose) {
              if (cover(upper,owner=>pending.has(owner)?drafts.get(owner):null)) break;
            }
            chosen=[...pending].find(id=>drafts.get(id).above.length);
          }
        }
        if (chosen===undefined) {
          let best=-Infinity;
          for (const id of pending) {
            const reaches=[...incoming.get(id)].filter(owner=>pending.has(owner)).length;
            const length=byId.get(id).cells.length;
            const score=reaches/(mode==='short-roots'?length**2:Math.sqrt(length));
            if (score>best) {chosen=id;best=score;}
          }
        }
        place(chosen,route);
        pending.delete(chosen);
        if(mode==='short-roots' && !drafts.get(chosen).above.length) {
          cover(drafts.get(chosen),owner=>pending.has(owner) && byId.get(owner).cells.length>=byId.get(chosen).cells.length*2 ? drafts.get(owner) : null);
        }
      }
    } else {
      for (const id of order) {
        const extension = level.tutorial && level.number===1 ? null : extensionFor(byId.get(id),owner=>placed.get(owner));
        place(id,extension);
      }
    }

    if (mode==='reinforce') {
      // An exposed short tail can also cross over a later ribbon's body. This
      // delays its release without having to move the long ribbon's pull tab.
      for (const upper of loose) {
        cover(upper,owner=>{
          const lower=placed.get(owner);
          return rank.get(owner)>rank.get(upper.id) && !lower.contacts.has(upper.id) && lower.above.length<crossingLimit ? lower : null;
        });
      }
    }
    if (mode!=='source') {
      for (const layer of placed.values()) {
        if (layer.above.length<2) continue;
        const route = new Map(layer.cells.map((cell,index)=>[key(cell),index]));
        layer.above.sort((a,b)=>route.get(key(layer.contacts.get(a).cell))-route.get(key(layer.contacts.get(b).cell)));
      }
    }
    return [...placed.values()].reverse();
  }

  let layers = build(sourceOrder);
  if (!level.tutorial && (level.number>=5 || level.custom)) {
    const shortFirst=[...sourceOrder].sort((a,b)=>byId.get(a).cells.length-byId.get(b).cells.length);
    const lengthBand=[...sourceOrder].sort((a,b)=>Math.floor(byId.get(a).cells.length/3)-Math.floor(byId.get(b).cells.length/3));
    const longest = new Set(shortFirst.slice(-Math.ceil(shortFirst.length/4)));
    let best = zipperOpeningScore(level,layers,longest);
    for (const [order,mode] of [[sourceOrder,'reinforce'],[shortFirst,'grow'],[shortFirst,'short-roots'],[lengthBand,'short-roots']]) {
      const candidate = build(order,mode);
      const score = zipperOpeningScore(level,candidate,longest);
      if (score>=best) continue;
      layers=candidate;
      best=score;
    }
  }

  const neighbors = new Map(layers.map(layer=>[layer.id,new Set()]));
  const byLayer = new Map(layers.map(layer=>[layer.id,layer]));
  for (const layer of layers) {
    for (const id of layer.above) {
      neighbors.get(layer.id).add(byLayer.get(id));
      neighbors.get(id).add(layer);
    }
  }
  // Leave the source colors where they already distinguish the touching tapes.
  for (const layer of layers) {
    const used = new Set([...neighbors.get(layer.id)].map(neighbor => neighbor.color));
    if (!used.has(layer.color)) continue;
    for (let color = 0; color < ZIPPER_COLOR_COUNT; color++) {
      if (used.has(color)) continue;
      layer.color = color;
      break;
    }
  }
  return byLayer;
}

function zipperOpeningScore(level,layers,longest) {
  const blockers = new Map(layers.map(layer=>[layer.id,new Set(layer.above)]));
  const dependents = new Map(layers.map(layer=>[layer.id,new Set()]));
  for (const layer of layers) {
    for (const id of layer.above) dependents.get(id).add(layer.id);
  }
  const choices = layers.filter(layer=>!layer.above.length);
  const opening = choices.length/layers.length;
  const longOpening = choices.filter(layer=>longest.has(layer.id)).length/longest.size;
  const early = Math.max(1,Math.ceil(layers.length/2));
  const easiest = Math.max(...['wide','narrow','random'].map(strategy=>{
    const {choices:frontier} = choiceTrace(level,strategy,{blockers,dependents});
    return frontier.slice(0,early).reduce((sum,count,step)=>sum+count/(layers.length-step),0)/early;
  }));
  return longOpening*2.75+opening*6+easiest*7;
}

export class ZipperState extends PuzzleState {
  constructor(level) {
    super(zipperOpeningLevel(level));
    this.layers = zipperLayout(this.level);
    this.pulls = new Map();
    this.deletes = 3;
  }

  deleteZipper(id) {
    if(this.won||this.lost||!this.deletes)return {type:'finished'};
    const piece=this.remaining.find(item=>item.id===id);
    if(!piece)return {type:'missing'};
    this.deletes--;
    this.pulls.delete(id);
    return this.removePiece(piece);
  }

  blocker(id, remaining = new Set(this.remaining.map(piece => piece.id))) {
    return this.layers.get(id)?.above.find(upper => remaining.has(upper)) ?? null;
  }

  available() {
    const remaining = new Set(this.remaining.map(piece => piece.id));
    return this.remaining.filter(piece => this.blocker(piece.id, remaining) === null);
  }

  attempt(id) {
    const result = super.attempt(id);
    if (result.type === 'escaped' || result.type === 'blocked') this.pulls.delete(id);
    return result;
  }
}
