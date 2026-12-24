// AUTO-SYNCED from packages/puzzle-engine/custom-levels.js — edit the source in packages/ and run "npm run sync".
import {DIFFICULTIES,validateLevel,analyzeLevel} from './analysis.js';
const CUSTOM_KEY='arrow-escape-editor-v1';
export const newCustomId=()=>`custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;
export function customDocument(level,{name='My puzzle',targetDifficulty='Normal',id=newCustomId()}={}){
  return {schemaVersion:1,id,name:String(name).slice(0,80),targetDifficulty:DIFFICULTIES.includes(targetDifficulty)?targetDifficulty:'Normal',cols:level.cols,rows:level.rows,shape:'custom',mask:level.mask.map(c=>[...c]),arrows:level.arrows.map((a,i)=>({id:i,color:a.color,cells:a.cells.map(c=>[...c])}))};
}
export function readCustomDocument(text,{allowEmpty=false}={}){
  if(typeof text!=='string'||text.length>2000000)throw new Error('Use a JSON level smaller than 2 MB.');
  const raw=JSON.parse(text);
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Use an exported level JSON object.');
  if(raw.schemaVersion!==1)throw new Error('Unsupported level file version.');
  if(!Array.isArray(raw.mask)||!Array.isArray(raw.arrows))throw new Error('Layout and arrows must be arrays.');
  if(raw.mask.length>2304||raw.arrows.length>1152)throw new Error('This level exceeds the supported grid size.');
  const pair=c=>Array.isArray(c)&&c.length===2&&c.every(Number.isInteger);
  if(!raw.mask.every(pair)||!raw.arrows.every(a=>a&&Array.isArray(a.cells)&&a.cells.length<=2304&&a.cells.every(pair)))throw new Error('Use integer [column, row] cell pairs for the layout and every arrow.');
  const doc=customDocument({cols:raw.cols,rows:raw.rows,mask:raw.mask??[],arrows:raw.arrows??[]},{name:raw.name,targetDifficulty:raw.targetDifficulty,id:/^custom-[a-z0-9-]+$/.test(raw.id)?raw.id:newCustomId()});
  const empty=allowEmpty&&doc.mask.length===0&&doc.arrows.length===0;
  const errors=validateLevel(doc).filter(e=>!((allowEmpty&&e.startsWith('Add at least'))||(empty&&e.startsWith('Draw a grid'))));if(errors.length)throw new Error(errors.join(' '));
  return doc;
}
export function exportCustomDocument(doc){
  const metrics=analyzeLevel(doc);if(!metrics.solvable)throw new Error(metrics.errors.join(' '));
  return JSON.stringify({...customDocument(doc,doc),measured:{difficulty:metrics.difficulty,score:metrics.score}},null,2);
}
export function loadCustomLevels(storage,storageKey=CUSTOM_KEY){try{storage??=globalThis.localStorage;const raw=JSON.parse(storage.getItem(storageKey))??[];if(!Array.isArray(raw))return [];return raw.slice(0,20).flatMap(x=>{try{return [readCustomDocument(JSON.stringify(x),{allowEmpty:true})];}catch{return [];}});}catch{return [];}}
export function saveCustomLevel(doc,storage,storageKey=CUSTOM_KEY){
  try{storage??=globalThis.localStorage;const list=loadCustomLevels(storage,storageKey).filter(x=>x.id!==doc.id);list.unshift(customDocument(doc,doc));storage.setItem(storageKey,JSON.stringify(list.slice(0,20)));return true;}catch{return false;}
}
export function loadPlayableCustom(id,storage,storageKey=CUSTOM_KEY){
  const doc=loadCustomLevels(storage,storageKey).find(x=>x.id===id);if(!doc)throw new Error('This puzzle is not saved in this browser.');
  const metrics=analyzeLevel(doc);if(!metrics.solvable)throw new Error(metrics.errors.join(' '));
  return {...doc,number:0,difficulty:metrics.difficulty,metrics,presentationScale:1,minCellPixels:Math.max(doc.cols,doc.rows)>14?24:0,custom:true};
}
