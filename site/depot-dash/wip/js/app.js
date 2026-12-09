import {startPaperGame} from './paper-game.js';
import {DEPOT_LEVELS} from './campaign.js';
import {DepotState} from './game-engine.js';
import {DepotDashView} from './game-renderer.js';

startPaperGame({id:'depot-dash',levels:DEPOT_LEVELS,State:DepotState,View:DepotDashView,campaignRevision:3,compatibleOpeningLevels:18,rules:[
  'Drag cars, vans and trucks forward or backward along their lane.',
  'Swipe a numbered car out through the matching gate, or tap the gate when the lane is clear. Dispatch car 1 before car 2.',
  'Each slide counts as one move, regardless of distance. With a keyboard, focus a vehicle and use its arrow keys. Enter dispatches a marked car.'
]});
