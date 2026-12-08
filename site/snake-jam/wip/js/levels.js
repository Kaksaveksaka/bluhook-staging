// AUTO-SYNCED from packages/puzzle-engine/levels.js — edit the source in packages/ and run "npm run sync".
import {CAMPAIGN_RECORDS} from './campaign-data.js';
import {unpackLevel} from './level-codec.js';
import {CAMPAIGN_SIZE} from './progression.js';
export {shapeContains,SHAPES,SHAPE_META} from './generator.js';
export {CAMPAIGN_SIZE} from './progression.js';
export function levelConfig(number){
  if(!Number.isSafeInteger(number)||number<1||number>CAMPAIGN_SIZE)throw new Error(`Choose level 1–${CAMPAIGN_SIZE}.`);
  const r=CAMPAIGN_RECORDS[number-1];return {number:r.number,cols:r.cols,rows:r.rows,shape:r.shape,difficulty:r.difficulty,phase:r.phase,lesson:r.lesson,metrics:r.metrics,giant:r.cols>=30,large:r.cols>=24};
}
export function generateLevel(number){levelConfig(number);return unpackLevel(CAMPAIGN_RECORDS[number-1]);}
