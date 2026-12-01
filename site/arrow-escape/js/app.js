import {PuzzleState, availableArrows} from './engine.js';
import {generateLevel,levelConfig,CAMPAIGN_SIZE} from './levels.js';
import {CAMPAIGN_VERSION} from './progression.js';
import {AdsController} from './ads.js';
import {PlaytestLog} from './telemetry.js';
import {loadPlayableCustom} from './custom-levels.js';
import {BoardRenderer} from './renderer.js';
import {loadProgress,saveProgress} from './storage.js';

const $=id=>document.getElementById(id);
const icon=name=>`<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
let progress=loadProgress(),state,messageTimer,page=0,audioContext,lastEscape=0,streak=0,adBusy=false,attemptSerial=0,attemptId,attemptStartedAt=0,moveCount=0,hintsUsed=0,outcomeLogged=false;
const inFlight=new Set(),escapePromises=new Map();
const isBusy=()=>inFlight.size>0||adBusy;
const renderer=new BoardRenderer($('board'));
const modal=$('modal');
const reducedMotion=()=>progress.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;

const playtest=new PlaytestLog();
const ads=new AdsController({provider:globalThis.ArrowEscapeAdProvider??null,
  onPause:()=>{adBusy=true;renderer.inputLocked=true;ads.hideBanner();modal.close();audioContext?.suspend?.();updateUI();},
  onResume:()=>{adBusy=false;renderer.inputLocked=false;if(progress.sound)audioContext?.resume?.();updateUI();},
  onEvent:(type,detail)=>playtest.record(type,{...detail,attempt:attemptId})});
const adContext=()=>({level:state.level.number,custom:!!state.level.custom,attempt:attemptId,visible:!document.hidden});
function attachBanner(screen){const slot=$('ad-banner');if(!slot)return;slot.hidden=false;slot.hidden=!ads.mountBanner(slot,{...adContext(),screen});}
function downloadJSON(value,name){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

function sound(type) {
  if(!progress.sound||adBusy)return;
  try {
    audioContext??=new (window.AudioContext||window.webkitAudioContext)();
    if(audioContext.state==='suspended')audioContext.resume();
    const notes=type==='escape'?[523.25,659.25]:type==='win'?[523.25,659.25,783.99,1046.5]:type==='blocked'?[175,146.83]:[440];
    notes.forEach((frequency,i)=>{
      const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
      oscillator.type='sine';oscillator.frequency.value=frequency*(type==='escape'?1+Math.min(streak,6)*.055:1);
      gain.gain.setValueAtTime(0,audioContext.currentTime+i*.085);
      gain.gain.linearRampToValueAtTime(.055,audioContext.currentTime+i*.085+.015);
      gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+i*.085+.23);
      oscillator.connect(gain);gain.connect(audioContext.destination);
      oscillator.start(audioContext.currentTime+i*.085);oscillator.stop(audioContext.currentTime+i*.085+.25);
    });
  }catch {/* Sound is optional when audio output is unavailable. */}
}
function haptic(pattern){if(!reducedMotion())try{navigator.vibrate?.(pattern);}catch{}}
function persist(){saveProgress(progress);}
function heartsMarkup(count){return Array.from({length:3},(_,i)=>`<svg class="heart ${i>=count?'empty':''}" aria-hidden="true"><use href="#i-heart"/></svg>`).join('');}
function updateUI(deferHearts=false) {
  document.documentElement.classList.toggle('reduced-motion',reducedMotion());
  $('level-number').textContent=state.level.custom?'TEST':String(state.level.number).padStart(2,'0');
  $('difficulty').textContent=state.level.difficulty;
  $('difficulty').classList.toggle('hard',['Hard','Very Hard','Extreme'].includes(state.level.difficulty));
  if(!deferHearts){$('hearts').innerHTML=heartsMarkup(state.hearts);
    $('hearts').setAttribute('aria-label',`${state.hearts} hearts remaining`);}
  $('hint-button').disabled=isBusy()||(!state.hints&&!ads.rewardAllowed('hint',adContext()))||state.won||state.lost;
  $('hint-button').setAttribute('aria-label',`Get a hint. ${state.hints} hints remaining.`);
  $('level-title').disabled=isBusy();
  $('board-finish').hidden=isBusy()||!(state.won||state.lost);
  $('board-finish-title').textContent=state.won?'A little room to breathe.':'Every tangle has a way out.';
  $('board-finish-action').textContent=state.won?'Next little puzzle →':'Try this puzzle again ↻';
  $('guides-button').setAttribute('aria-pressed',String(progress.guides));
}
function startLevel(number,customLevel=null) {
  if(state&&!outcomeLogged)playtest.record('level_abandon',{attempt:attemptId,level:state.level.number,custom:!!state.level.custom,moves:moveCount});
  state=new PuzzleState(customLevel??generateLevel(Math.max(1,Math.min(CAMPAIGN_SIZE,number))));
  inFlight.clear();escapePromises.clear();
  if(!state.level.custom){progress.level=state.level.number;persist();}
  attemptId=`${Date.now().toString(36)}-${++attemptSerial}`;attemptStartedAt=performance.now();moveCount=0;hintsUsed=0;outcomeLogged=false;
  ads.hideBanner();renderer.render(state,progress.guides);updateUI();
  playtest.record('level_start',{campaignRevision:CAMPAIGN_VERSION,level:state.level.number,attempt:attemptId,custom:!!state.level.custom,difficulty:state.level.difficulty,initialChoices:availableArrows(state.remaining,state.level.cols,state.level.rows).length});
  $('board-message').classList.remove('visible');clearTimeout(messageTimer);
}
async function nextPuzzle(){
  if(isBusy())return;
  if(state.level.custom){location.href=`editor.html?draft=${encodeURIComponent(state.level.id)}`;return;}
  if(state.level.number>=CAMPAIGN_SIZE){showLevels(0);return;}
  const completed=state.level.number;closeModal();
  await ads.betweenLevels({...adContext(),transition:'level_complete'});startLevel(completed+1);
}
function message(text,duration=2300) {
  clearTimeout(messageTimer);$('board-message').textContent=text;
  $('board-message').classList.add('visible');
  messageTimer=setTimeout(()=>$('board-message').classList.remove('visible'),duration);
}
async function attempt(id) {
  if(adBusy||modal.open||!state||state.won||state.lost||inFlight.has(id))return;
  const hadFocus=document.activeElement?.closest?.('.arrow-piece')?.dataset.id===String(id);
  const beforeChoices=availableArrows(state.remaining,state.level.cols,state.level.rows).length;
  const result=state.attempt(id);
  if(result.type==='missing'||result.type==='finished')return;
  moveCount++;
  inFlight.add(id);
  updateUI(result.type==='blocked');
  const afterChoices=availableArrows(state.remaining,state.level.cols,state.level.rows).length;
  playtest.record(result.type==='blocked'?'wrong_move':'arrow_freed',{attempt:attemptId,level:state.level.number,arrow:id,beforeChoices,afterChoices,unlocked:result.type==='escaped'?afterChoices-beforeChoices+1:0,elapsedMs:Math.round(performance.now()-attemptStartedAt)});
  if(result.type==='blocked') {
    await renderer.blocked(id,result.blocker,reducedMotion(),()=>{
      updateUI();sound('blocked');haptic([18,25,24]);
      $('hearts').children[state.hearts]?.classList.add('heart-lost');
      message(state.hearts===1?'One heart left. Follow the arrow ahead.':'A little tangled! Clear the path ahead.');
    });
    inFlight.delete(id);
    updateUI();
    if(state.lost){outcomeLogged=true;playtest.record('level_fail',{attempt:attemptId,level:state.level.number,moves:moveCount,hints:hintsUsed,elapsedMs:Math.round(performance.now()-attemptStartedAt)});showLost();}
    return;
  }
  const now=performance.now();streak=now-lastEscape<2400?streak+1:0;lastEscape=now;
  sound('escape');haptic(8);
  renderer.setGuides(progress.guides);
  const escapePromise=renderer.escape(result.arrow,reducedMotion());
  escapePromises.set(id,escapePromise);
  await escapePromise;
  escapePromises.delete(id);
  inFlight.delete(id);
  if(hadFocus){const next=renderer.groups.values().next().value;next?.focus({preventScroll:true});}
  if(state.won){
    if(escapePromises.size>0)await Promise.all(escapePromises.values());
    if(!outcomeLogged){
      outcomeLogged=true;
      if(!state.level.custom){progress.completed[state.level.number]=Math.max(progress.completed[state.level.number]??0,state.hearts);persist();ads.noteWin(state.level.number);}
      playtest.record('level_complete',{campaignRevision:CAMPAIGN_VERSION,attempt:attemptId,level:state.level.number,custom:!!state.level.custom,moves:moveCount,mistakes:state.mistakes,hints:hintsUsed,elapsedMs:Math.round(performance.now()-attemptStartedAt)});
      sound('win');await renderer.complete(reducedMotion());
      celebrate();
      if(!reducedMotion())await new Promise(r=>setTimeout(r,450));
      updateUI();showWon();
    }
  } else {
    updateUI();
  }
}
function showModal(html){
  ads.hideBanner();
  $('modal-content').innerHTML=html;
  if(!modal.open)modal.showModal();
  $('modal-content').scrollTop=0;
}
function closeModal(){ads.hideBanner();modal.close();}
function showHow(){
  showModal(`<div class="modal-eyebrow">A SMALL GUIDE TO A GREAT ESCAPE</div><h2>A little untangling.<br>A lot of satisfaction.</h2><p>Every arrow wants a way out. Help them find it.</p><ol class="instruction-list"><li><span>1</span><div><b>Look where it's pointing.</b><small>An arrow can leave when the line ahead of its tip is clear, all the way to the edge.</small></div></li><li><span>2</span><div><b>Tap it. Let it go.</b><small>Tap anywhere on the arrow. If another arrow blocks its path, you'll lose one of your three hearts.</small></div></li><li><span>3</span><div><b>Drag, pinch, and explore.</b><small>Drag anywhere to move the grid. Pinch or scroll to zoom; Fit brings the whole shape back. Guides show paths; Hint finds a safe arrow.</small></div></li></ol><button class="modal-primary" id="got-it">Let's play ${icon('arrow')}</button><p class="modal-copy-footnote">Keyboard: Tab between arrows, then Enter or Space to release. G = guides · H = hint · U = undo · + / − = zoom · Arrow keys = pan · 0 = fit.</p>`);
  $('got-it').onclick=closeModal;
}
function showLevels(newPage=Math.floor((state.level.number-1)/20)) {
  page=Math.max(0,Math.min(Math.floor((CAMPAIGN_SIZE-1)/20),newPage));
  const first=page*20+1;
  showModal(`<div class="modal-eyebrow">YOUR LITTLE JOURNEY</div><h2>Pick your next pause.</h2><p>Fresh tangles, one level at a time. There's always another way out.</p><div class="level-grid">${Array.from({length:Math.min(20,CAMPAIGN_SIZE-first+1)},(_,i)=>{
    const n=first+i,config=levelConfig(n);
    return `<button class="level-option ${n===state.level.number?'current':''} ${progress.completed[n]?'completed':''} ${['Hard','Very Hard','Extreme'].includes(config.difficulty)?'hard-level':''}" data-level="${n}" aria-label="Level ${n}${progress.completed[n]?`, completed with ${progress.completed[n]} hearts`:''}${`, ${config.difficulty}`}">${String(n).padStart(2,'0')}<small>${config.difficulty.toUpperCase()}</small></button>`;
  }).join('')}</div><div class="level-pagination"><button id="previous-levels" ${page===0?'disabled':''}>← Previous</button><span>${first}–${Math.min(first+19,CAMPAIGN_SIZE)}</span><button id="next-levels" ${first+20>CAMPAIGN_SIZE?'disabled':''}>Next →</button></div><p class="modal-copy-footnote">500 puzzles · Progress is saved in this browser. A check means you've untangled it.</p><div id="ad-banner" class="ad-banner" hidden aria-label="Advertisement"></div>`);
  $('modal-content').querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{closeModal();startLevel(Number(b.dataset.level));});
  attachBanner('levels');
  $('previous-levels').onclick=()=>showLevels(page-1);$('next-levels').onclick=()=>showLevels(page+1);
}
function showSettings(){
  showModal(`<div class="modal-eyebrow">MAKE YOURSELF COMFORTABLE</div><h2>Your kind of quiet.</h2><div class="setting-row"><div><b>Little sound effects</b><small>A soft pop for every escape.</small></div><button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button></div><div class="setting-row"><div><b>Path guides</b><small>See the line ahead of each arrow.</small></div><button id="setting-guides" class="switch" role="switch" aria-label="Path guides" aria-checked="${progress.guides}"></button></div><div class="setting-row"><div><b>Less motion</b><small>Instant escapes, a calmer board.</small></div><button id="setting-motion" class="switch" role="switch" aria-label="Reduce motion" aria-checked="${progress.reducedMotion}"></button></div><p class="modal-copy-footnote">Your settings and completed levels stay saved on this device.</p><div class="settings-actions"><button class="modal-secondary" id="settings-restart">Restart</button><button class="modal-secondary" id="settings-undo">Undo</button><button class="modal-secondary" id="settings-levels">Levels</button><button class="modal-secondary" id="settings-help">How to play</button><a class="modal-secondary editor-link" id="settings-editor" href="editor.html">Level editor</a><button class="modal-secondary" id="settings-export">Export playtest data</button></div><button class="modal-primary" id="settings-done">Just right ${icon('check')}</button>`);
  for(const [id,name] of [['sound','sound'],['guides','guides'],['motion','reducedMotion']]){
    $(`setting-${id}`).onclick=()=>{
      progress[name]=!progress[name];persist();
      $(`setting-${id}`).setAttribute('aria-checked',String(progress[name]));
      renderer.setGuides(progress.guides);updateUI();if(name==='sound'&&progress.sound)sound('tap');
    };
  }
  $('settings-done').onclick=closeModal;
  $('settings-restart').onclick=()=>{closeModal();showRestart();};
  $('settings-undo').disabled=isBusy()||!state.history.length||state.won||state.lost;
  $('settings-undo').onclick=()=>{closeModal();undo();};
  $('settings-levels').disabled=isBusy();
  $('settings-levels').onclick=()=>showLevels();
  $('settings-help').onclick=showHow;
  $('settings-editor').href=state.level.custom?`editor.html?draft=${encodeURIComponent(state.level.id)}`:`editor.html?source=${state.level.number}`;
  $('settings-export').onclick=()=>downloadJSON(playtest.export(),'arrow-escape-playtest.json');
}
function showRestart(){
  if(isBusy())return;
  if(state.cleared===0&&state.mistakes===0){message('A fresh start. Find a clear path.');return;}
  showModal(`<div class="modal-eyebrow">A FRESH PERSPECTIVE</div><h2>Try a different way?</h2><p>Restart level ${state.level.number} with all your arrows, hearts, and hints back in place.</p><button class="modal-primary" id="confirm-restart">A clean slate ${icon('restart')}</button><button class="modal-secondary" id="keep-playing">Keep this puzzle going</button>`);
  $('confirm-restart').onclick=()=>{closeModal();startLevel(state.level.number,state.level.custom?state.level:null);};$('keep-playing').onclick=closeModal;
}
function showWon(){
  showModal(`<div class="success-content"><div class="modal-eyebrow">LEVEL ${state.level.custom?'TEST':String(state.level.number).padStart(2,'0')} · BEAUTIFULLY UNTANGLED</div><div class="success-art">${icon('check')}</div><h2>Room to breathe.</h2><p>Every arrow free. One little victory for you.</p><div class="result-hearts">${heartsMarkup(state.hearts)}</div><p class="result-stat">${state.level.arrows.length} arrows freed · ${state.mistakes===0?'A perfect escape':state.mistakes===1?'1 little detour':`${state.mistakes} little detours`}</p><button class="modal-primary" id="next-level">${state.level.custom?'Back to editor':state.level.number===CAMPAIGN_SIZE?'Campaign complete · Explore levels':'One more little puzzle'} ${icon('arrow')}</button><button class="modal-secondary" id="win-levels">Explore the levels</button><div id="ad-banner" class="ad-banner" hidden aria-label="Advertisement"></div></div>`);
  attachBanner('results');
  $('next-level').onclick=nextPuzzle;$('win-levels').onclick=()=>showLevels();
}
function showLost(){
  showModal(`<div class="success-content"><div class="modal-eyebrow">A LITTLE PAUSE, NOT THE END</div><div class="success-art" style="background:var(--pink)">${icon('heart')}</div><h2>Let's try a new angle.</h2><p>A few tangles got in the way. Take a breath,<br>and give this puzzle another go.</p><p class="result-stat">${state.cleared} of ${state.level.arrows.length} arrows made it out.</p><button class="modal-primary" id="retry-level">Try again ${icon('restart')}</button><button class="modal-secondary" id="lost-levels">Find a different puzzle</button>${ads.rewardAllowed('revive',adContext())?'<button class="modal-secondary" id="reward-revive">Watch ad · +1 heart</button>':''}</div>`);
  if($('reward-revive'))$('reward-revive').onclick=rewardRevive;
  $('retry-level').onclick=()=>{closeModal();startLevel(state.level.number,state.level.custom?state.level:null);};$('lost-levels').onclick=()=>showLevels();
}
function hint(){
  if(isBusy()||modal.open)return;
  if(!state.hints&&ads.rewardAllowed('hint',adContext())){showHintReward();return;}
  const arrow=state.hint();
  if(!arrow){message('All hints used. Look for a clear path to the edge.');return;}
  hintsUsed++;playtest.record('hint_used',{attempt:attemptId,level:state.level.number});
  sound('tap');renderer.highlight(arrow.id);updateUI();message('This one has a little room to move.',3000);
}
function showHintReward(){
  showModal(`<div class="modal-eyebrow">A LITTLE HELP</div><h2>Find a way forward.</h2><p>Your free hints are used. Watch an ad to receive one more hint, or keep solving at your own pace.</p><button class="modal-primary" id="reward-hint">Watch ad · +1 hint</button><button class="modal-secondary" id="skip-hint-ad">Keep playing</button>`);
  $('skip-hint-ad').onclick=closeModal;
  $('reward-hint').onclick=async()=>{
    const current=state;closeModal();
    const result=await ads.reward('hint',adContext(),()=>{if(state===current&&!state.won&&!state.lost)state.hints++;});
    updateUI();if(result.rewarded)hint();else message('No reward earned. You can keep playing.');
  };
}
async function rewardRevive(){
  const current=state;closeModal();
  const result=await ads.reward('revive',adContext(),()=>{if(state===current&&state.lost){state.hearts=1;outcomeLogged=false;}});
  updateUI();if(result.rewarded){playtest.record('revived',{attempt:attemptId,level:state.level.number});message('One more heart. Take your time.');}else showLost();
}
function toggleGuides(){if(adBusy)return;progress.guides=!progress.guides;persist();renderer.setGuides(progress.guides);updateUI();message(progress.guides?'Follow the dotted lines to the edge.':'A little less clutter.');}
function undo(){if(isBusy()||modal.open)return;if(state.undo()){renderer.render(state,progress.guides);updateUI();message('One step back. A fresh perspective.');}}
function celebrate(){
  if(reducedMotion())return;
  const layer=$('confetti-layer');
  for(let i=0;i<22;i++){
    const p=document.createElement('span');p.className='confetti-piece';
    p.style.cssText=`left:${Math.random()*100}%;background:${['#ffe454','#ff6588','#9c88dc'][i%3]};animation-delay:${Math.random()*.5}s;--drift:${Math.random()*160-80}px;transform:rotate(${Math.random()*180}deg);border-radius:${i%3===0?'50%':'2px'}`;
    layer.append(p);
  }
  setTimeout(()=>layer.replaceChildren(),3500);
}
$('board').addEventListener('click',e=>{const piece=e.target.closest('.arrow-piece');if(piece)attempt(Number(piece.dataset.id));});
$('board').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const piece=e.target.closest('.arrow-piece');if(piece){e.preventDefault();attempt(Number(piece.dataset.id));}}});
$('guides-button').onclick=toggleGuides;$('hint-button').onclick=hint;
$('settings-button').onclick=()=>{if(!adBusy)showSettings();};
$('level-title').onclick=()=>showLevels();
$('fit-button').onclick=()=>{if(adBusy)return;renderer.fit();renderer.clearHighlight();const board=$('board');if(!reducedMotion()){board.classList.remove('fit-pulse');void board.getBoundingClientRect();board.classList.add('fit-pulse');}message('Everything in view. A fresh perspective.');};
$('modal-close').onclick=closeModal;
$('board-finish-action').onclick=()=>state.won?nextPuzzle():startLevel(state.level.number,state.level.custom?state.level:null);
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
document.addEventListener('keydown',e=>{
  if(adBusy||modal.open||e.ctrlKey||e.metaKey||e.altKey||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
  if(e.key.toLowerCase()==='g'){e.preventDefault();toggleGuides();}
  if(e.key.toLowerCase()==='h'){e.preventDefault();hint();}
  if(e.key.toLowerCase()==='u'){e.preventDefault();undo();}
});
const customId=new URLSearchParams(location.search).get('custom');
if(customId){try{startLevel(0,loadPlayableCustom(customId));}catch(error){startLevel(progress.level);message(error.message,4000);}}
else startLevel(progress.level);
