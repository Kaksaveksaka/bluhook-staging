import {startPaperGame} from './paper-game.js';
import {DEPOT_LEVELS} from './campaign.js';
import {DepotState} from './game-engine.js';
import {DepotDashView} from './game-renderer.js';

startPaperGame({id:'depot-dash',levels:DEPOT_LEVELS,State:DepotState,View:DepotDashView,campaignRevision:4,maxHints:5,rewardHints:5,previousBoardFits:level=>level&&!level.expanded,rules:[
  'Drag cars, vans and trucks forward or backward along their lane.',
  'Vehicles slide around fixed loading bays in the larger depots.',
  'Swipe a numbered car out through the matching gate, or tap the gate when its lane is clear. Dispatch them in number order.',
  'Each slide counts as one move, regardless of distance. With a keyboard, focus a vehicle and use its arrow keys. Enter dispatches a marked car.'
]});
