import {startPaperGame} from './paper-game.js';
import {CABLE_LEVELS} from './campaign.js';
import {CableState} from './game-engine.js';
import {CableLinkView} from './game-renderer.js';

startPaperGame({id:'cable-garden',levels:CABLE_LEVELS,State:CableState,View:CableLinkView,campaignRevision:4,previousBoardFits:level=>level&&!level.expanded,rules:[
  'Drag between matching sockets. Fill every tile with cable.',
  'A matching cable must visit its relay. At a bridge, go left or right over the deck, or up or down through the tunnel.',
  'Drag backward to erase part of a cable. With a keyboard, focus a socket and press Enter, then use the arrow keys.'
]});
