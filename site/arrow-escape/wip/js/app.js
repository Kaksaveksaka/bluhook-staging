import {PuzzleState, availableArrows} from './engine.js';
import {generateLevel,levelConfig,CAMPAIGN_SIZE} from './levels.js';
import {CAMPAIGN_VERSION} from './progression.js';
import {AdsController} from './ads.js';
import {PlaytestLog} from './telemetry.js';
import {loadPlayableCustom} from './custom-levels.js';
import {BoardRenderer} from './renderer.js';
import {loadProgress,saveProgress} from './storage.js';

const $=id=>document.getElementById(id);
const playLayout=document.querySelector('.play-layout');
const icon=(name,cls='')=>`<svg${cls?` class="${cls}"`:''} aria-hidden="true"><use href="#i-${name}"/></svg>`;
const difficultyKey=label=>String(label||'Easy').toLowerCase().replace(/\s+/g,'-');
let progress=loadProgress(),state,messageTimer,reviveTimer=null,homeHideTimer=null,modalDismissible=true,page=0,audioContext,lastEscape=0,streak=0,adBusy=false,attemptSerial=0,attemptId,attemptStartedAt=0,moveCount=0,hintsUsed=0,outcomeLogged=false;
const inFlight=new Set(),escapePromises=new Map();
const isBusy=()=>inFlight.size>0||adBusy;
const renderer=new BoardRenderer($('board'));
const modal=$('modal');
const reducedMotion=()=>progress.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;

const playtest=new PlaytestLog();
const ads=new AdsController({provider:globalThis.ArrowEscapeAdProvider??null,
  onPause:()=>{adBusy=true;renderer.inputLocked=true;ads.hideBanner();closeModal();audioContext?.suspend?.();updateUI();},
  onResume:()=>{adBusy=false;renderer.inputLocked=false;if(progress.sound)audioContext?.resume?.();updateUI();},
  onEvent:(type,detail)=>playtest.record(type,{...detail,attempt:attemptId})});
const adContext=()=>({level:state.level.number,custom:!!state.level.custom,attempt:attemptId,visible:!document.hidden});
function attachBanner(screen){const slot=$('ad-banner');if(!slot)return;slot.hidden=false;slot.hidden=!ads.mountBanner(slot,{...adContext(),screen});}
function downloadJSON(value,name){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

function stopReviveCountdown(){
  if(reviveTimer){clearInterval(reviveTimer);reviveTimer=null;}
}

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
function haptic(pattern){if(progress.vibration&&!reducedMotion())try{navigator.vibrate?.(pattern);}catch{}}
function persist(){saveProgress(progress);}
function syncBoardProgress(){
  if(!state||state.level.custom)return;
  if(state.won||state.lost){
    progress.board=null;
  }else{
    progress.board={
      level:state.level.number,
      clearedIds:state.history.map(a=>a.id),
      hearts:state.hearts,
      mistakes:state.mistakes,
      hints:state.hints
    };
  }
  persist();
}
function heartsMarkup(count){return Array.from({length:3},(_,i)=>`<svg class="heart ${i>=count?'empty':''}" aria-hidden="true"><use href="#i-heart"/></svg>`).join('');}

function updateSoundButton(){
  for(const id of ['sound-button','home-sound-button']){
    const btn=$(id);
    if(!btn)continue;
    btn.setAttribute('aria-pressed',String(progress.sound));
    btn.setAttribute('aria-label',progress.sound?'Mute sound':'Unmute sound');
    btn.innerHTML=icon(progress.sound?'sound-hud':'muted');
  }
}

function updateVibrateButton(){
  const btn=$('home-vibrate-button');
  if(!btn)return;
  btn.setAttribute('aria-pressed',String(progress.vibration));
  btn.setAttribute('aria-label',progress.vibration?'Disable vibration':'Enable vibration');
  btn.innerHTML=icon(progress.vibration?'vibrate-hud':'vibrate-off-hud');
}

function unlockedLevel(){
  const done=Object.keys(progress.completed).map(Number);
  const maxDone=done.length?Math.max(...done):0;
  return Math.min(CAMPAIGN_SIZE,Math.max(progress.level,state?.level?.custom?1:(state?.level?.number??1),maxDone+1));
}

function updateProgressPill(){
  const pill=$('level-title');
  if(!pill||!state)return;
  const total=state.level.arrows.length||1;
  const rawPct=Math.min(100,Math.max(0,Math.round((state.cleared/total)*100)));
  // Compensate for the capsule's rounded end-caps so the first arrow registers
  // past the left curve and the bar never looks full while arrows remain.
  let visualPct=0;
  if(state.cleared>=total)visualPct=100;
  else if(state.cleared>0)visualPct=Math.round(10+81*(state.cleared/total));
  pill.dataset.difficulty=difficultyKey(state.level.difficulty);
  pill.style.setProperty('--progress',`${visualPct}%`);
  pill.setAttribute('aria-label',`Level ${state.level.custom?'Test':state.level.number}, ${state.level.difficulty}, ${rawPct}% cleared. Choose a level.`);
}

function updateUI(deferHearts=false) {
  document.documentElement.classList.toggle('reduced-motion',reducedMotion());
  const isHardTier=['Hard','Very Hard','Extreme'].includes(state.level.difficulty);
  $('level-number').textContent=state.level.custom?'TEST':String(state.level.number).padStart(2,'0');
  $('difficulty').textContent=isHardTier?state.level.difficulty:'';
  $('difficulty').hidden=!isHardTier;
  $('difficulty').classList.toggle('hard',isHardTier);
  updateProgressPill();
  updateSoundButton();
  updateVibrateButton();
  if(!deferHearts){
    $('hearts').innerHTML=heartsMarkup(state.hearts);
    $('hearts').setAttribute('aria-label',`${state.hearts} hearts remaining`);
  }
  $('hint-button').disabled=isBusy()||(!state.hints&&!ads.rewardAllowed('hint',adContext()))||state.won||state.lost;
  $('hint-button').setAttribute('aria-label',`Get a hint. ${state.hints} hints remaining.`);
  $('level-title').disabled=isBusy();
  $('board-finish').hidden=isBusy()||!(state.won||state.lost);
  $('board-finish-title').textContent=state.won?'Level complete!':'Out of lives.';
  $('board-finish-action').textContent=state.won?'Next Level →':'Try Again ↻';
  $('guides-button').setAttribute('aria-pressed',String(progress.guides));
}

function startLevel(number,customLevel=null,{stayHome=false,restore=null}={}) {
  stopReviveCountdown();
  if(!stayHome)hideHome(false);
  if(state&&!outcomeLogged)playtest.record('level_abandon',{attempt:attemptId,level:state.level.number,custom:!!state.level.custom,moves:moveCount});
  state=new PuzzleState(customLevel??generateLevel(Math.max(1,Math.min(CAMPAIGN_SIZE,number))));
  if(restore&&!state.level.custom&&restore.level===state.level.number){
    const byId=new Map(state.level.arrows.map(a=>[a.id,a]));
    const history=[];
    for(const id of restore.clearedIds){const a=byId.get(id);if(a)history.push(a);}
    const clearedSet=new Set(history.map(a=>a.id));
    if(clearedSet.size<state.level.arrows.length&&restore.hearts>0){
      state.history=history;
      state.remaining=state.level.arrows.filter(a=>!clearedSet.has(a.id));
      state.hearts=restore.hearts;
      state.mistakes=restore.mistakes;
      state.hints=restore.hints;
    }
  }
  inFlight.clear();escapePromises.clear();
  if(!state.level.custom){
    progress.level=state.level.number;
    if(!restore)progress.board=null;
    persist();
  }
  attemptId=`${Date.now().toString(36)}-${++attemptSerial}`;attemptStartedAt=performance.now();moveCount=0;hintsUsed=0;outcomeLogged=false;
  ads.hideBanner();renderer.render(state,progress.guides);
  if(stayHome)renderer.fitFull();
  updateUI();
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
  if(adBusy||modal.open||playLayout.classList.contains('home-mode')||!state||state.won||state.lost||inFlight.has(id))return;
  const hadFocus=document.activeElement?.closest?.('.arrow-piece')?.dataset.id===String(id);
  const beforeChoices=availableArrows(state.remaining,state.level.cols,state.level.rows).length;
  const result=state.attempt(id);
  if(result.type==='missing'||result.type==='finished')return;
  syncBoardProgress();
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

function showModal(html,{wide=false,closable=true,dismissible=closable}={}){
  stopReviveCountdown();
  ads.hideBanner();
  modalDismissible=dismissible;
  modal.classList.toggle('modal-wide',wide);
  $('modal-close').hidden=!closable;
  $('modal-content').innerHTML=html;
  if(!modal.open)modal.showModal();
  $('modal-content').scrollTop=0;
}

function closeModal(){
  stopReviveCountdown();
  ads.hideBanner();
  if(modal.open)modal.close();
}

function targetPlayRect(){
  const r=playLayout?.getBoundingClientRect?.();
  if(r&&r.width&&r.height){
    const w=typeof window!=='undefined'&&window.innerWidth>r.width?window.innerWidth:r.width*.934;
    return {width:w,height:r.height*.685};
  }
  return null;
}

function showHome(){
  clearTimeout(homeHideTimer);homeHideTimer=null;
  closeModal();
  if(state.won&&!state.level.custom&&state.level.number<CAMPAIGN_SIZE){
    startLevel(state.level.number+1,null,{stayHome:true});
  }else if(state.lost||state.won){
    startLevel(state.level.number,state.level.custom?state.level:null,{stayHome:true});
  }
  playLayout.classList.add('home-mode');
  if($('board-wrap'))$('board-wrap').inert=true;
  renderer.inputLocked=true;
  renderer.clearHighlight();
  renderer.fitFull();
  updateSoundButton();
  updateVibrateButton();
  const screen=$('home-screen');
  screen.classList.remove('leaving');
  screen.hidden=false;
}

function hideHome(animate=false){
  clearTimeout(homeHideTimer);homeHideTimer=null;
  const screen=$('home-screen');
  const wasHome=playLayout.classList.contains('home-mode');
  playLayout.classList.remove('home-mode');
  if($('board-wrap'))$('board-wrap').inert=false;
  if(!adBusy)renderer.inputLocked=false;
  if(!screen)return;
  if(animate&&wasHome&&!reducedMotion()){
    screen.classList.add('leaving');
    renderer.animateToPlayView(false,targetPlayRect());
    homeHideTimer=setTimeout(()=>{
      screen.hidden=true;
      screen.classList.remove('leaving');
      homeHideTimer=null;
    },320);
  }else{
    screen.hidden=true;
    screen.classList.remove('leaving');
    if(animate&&wasHome)renderer.animateToPlayView(true,targetPlayRect());
  }
}

function showHow(){
  showModal(`
    <h2 id="modal-title" class="modal-heading">HOW TO PLAY</h2>
    <ol class="instruction-list">
      <li><span>1</span><div><b>Check the direction</b><small>An arrow escapes when nothing blocks the line ahead of its tip.</small></div></li>
      <li><span>2</span><div><b>Tap to release</b><small>Tap any clear arrow to send it flying. Hitting another arrow costs 1 heart.</small></div></li>
      <li><span>3</span><div><b>Pan, zoom &amp; use tools</b><small>Drag to move, pinch or scroll to zoom. Use Guides, Hint, or Fit anytime.</small></div></li>
    </ol>
    <button class="modal-primary" id="got-it">${icon('arrow')}<span>Let's Play</span></button>
    <p class="modal-copy-footnote">Keyboard: Tab + Enter · G Guides · H Hint · U Undo · 0 Fit</p>
  `,{closable:true,dismissible:true});
  $('got-it').onclick=closeModal;
}

function showLevels(newPage=Math.floor((state.level.number-1)/20)) {
  const totalPages=Math.ceil(CAMPAIGN_SIZE/20);
  page=Math.max(0,Math.min(totalPages-1,newPage));
  const first=page*20+1,last=Math.min(first+19,CAMPAIGN_SIZE);
  const maxUnlocked=unlockedLevel();
  const chunkStart=Math.floor(page/5)*5;
  const dotCount=Math.min(5,totalPages-chunkStart);
  showModal(`
    <h2 id="modal-title" class="modal-heading">LEVEL SELECT</h2>
    <div class="level-grid">${Array.from({length:last-first+1},(_,i)=>{
      const n=first+i,config=levelConfig(n),hearts=progress.completed[n]||0,isCurrent=n===state.level.number&&!state.level.custom,isLocked=n>maxUnlocked&&!hearts&&!isCurrent;
      if(isLocked){
        return `<button class="level-option locked" data-level="${n}" disabled aria-label="Level ${n}, locked">${icon('lock')}</button>`;
      }
      const showDiff=['Hard','Very Hard','Extreme'].includes(config.difficulty);
      const shortDiff=config.difficulty==='Very Hard'?'V.HARD':config.difficulty.toUpperCase();
      return `<button class="level-option ${isCurrent?'current':''} ${hearts?'completed':''}" data-level="${n}" aria-label="Level ${n}${hearts?`, completed with ${hearts} hearts`:''}, ${config.difficulty}">${n}${showDiff?`<small>${shortDiff}</small>`:''}${hearts?`<span class="tile-hearts" aria-hidden="true">${heartsMarkup(hearts)}</span>`:''}</button>`;
    }).join('')}</div>
    <div class="level-pagination" aria-label="Levels ${first} to ${last}">
      <button class="page-arrow" id="previous-levels" aria-label="Previous levels" ${page===0?'disabled':''}>${icon('arrow-left')}</button>
      <div class="page-center">
        <div class="page-dots">${Array.from({length:dotCount},(_,i)=>{
          const p=chunkStart+i;
          return `<button class="page-dot ${p===page?'active':''}" data-page="${p}" aria-label="Page ${p+1}" ${p===page?'aria-current="page"':''}></button>`;
        }).join('')}</div>
        <span class="page-range" id="levels-range">${first}–${last}</span>
      </div>
      <button class="page-arrow" id="next-levels" aria-label="Next levels" ${page>=totalPages-1?'disabled':''}>${icon('arrow')}</button>
    </div>
    <div id="ad-banner" class="ad-banner" hidden aria-label="Advertisement"></div>
  `,{wide:true,closable:true,dismissible:true});
  $('modal-content').querySelectorAll('[data-level]:not(:disabled)').forEach(b=>b.onclick=()=>{hideHome();closeModal();startLevel(Number(b.dataset.level));});
  $('modal-content').querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>showLevels(Number(b.dataset.page)));
  attachBanner('levels');
  $('previous-levels').onclick=()=>showLevels(page-1);
  $('next-levels').onclick=()=>showLevels(page+1);
}

function showSettings(){
  showModal(`
    <h2 id="modal-title" class="modal-heading">SETTINGS</h2>
    <div class="settings-toggles">
      <div class="setting-row">
        <span class="setting-label">${icon('sound')}<span>Sound</span></span>
        <button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button>
      </div>
      <div class="setting-row">
        <span class="setting-label">${icon('vibrate')}<span>Vibration</span></span>
        <button id="setting-vibration" class="switch" role="switch" aria-label="Vibration" aria-checked="${progress.vibration}"></button>
      </div>
    </div>
    <div class="modal-stack">
      <button class="modal-btn" id="settings-levels">${icon('grid','grid-icon')}<span>Levels</span></button>
      <button class="modal-btn" id="settings-restart">${icon('restart')}<span>Restart</span></button>
      <button class="modal-btn" id="settings-home">${icon('home')}<span>Home</span></button>
    </div>
  `,{closable:true,dismissible:true});
  for(const [id,name] of [['sound','sound'],['vibration','vibration']]){
    $(`setting-${id}`).onclick=()=>{
      progress[name]=!progress[name];persist();
      $(`setting-${id}`).setAttribute('aria-checked',String(progress[name]));
      updateUI();
      if(name==='sound'&&progress.sound)sound('tap');
      if(name==='vibration'&&progress.vibration)haptic(12);
    };
  }
  $('settings-levels').disabled=isBusy();
  $('settings-levels').onclick=()=>showLevels();
  $('settings-restart').onclick=()=>{closeModal();showRestart();};
  $('settings-home').onclick=showHome;
}

function showRestart(){
  if(isBusy())return;
  if(state.cleared===0&&state.mistakes===0){message('A fresh start. Find a clear path.');return;}
  showModal(`
    <h2 id="modal-title" class="modal-heading">RESTART?</h2>
    <p class="modal-caption">Reset Level ${state.level.custom?'TEST':String(state.level.number).padStart(2,'0')} with all arrows, hearts, and hints restored.</p>
    <div class="modal-stack">
      <button class="modal-primary" id="confirm-restart">${icon('restart')}<span>Restart</span></button>
      <button class="modal-btn" id="keep-playing"><span>Keep Playing</span></button>
    </div>
  `,{closable:false,dismissible:true});
  $('confirm-restart').onclick=()=>{closeModal();startLevel(state.level.number,state.level.custom?state.level:null);};
  $('keep-playing').onclick=closeModal;
}

function showWon(){
  const nextLabel=state.level.custom?'Back to Editor':state.level.number===CAMPAIGN_SIZE?'Explore Levels':'Next Level';
  const nextDifficulty=!state.level.custom&&state.level.number<CAMPAIGN_SIZE?levelConfig(state.level.number+1).difficulty:null;
  const showNextDiff=['Hard','Very Hard','Extreme'].includes(nextDifficulty);
  const nextBadge=showNextDiff?`<span class="next-diff-badge" id="next-level-difficulty" data-difficulty="${difficultyKey(nextDifficulty)}">${icon('flame')}<span>${nextDifficulty}</span></span>`:'';
  showModal(`
    <div class="modal-center">
      <h2 id="modal-title" class="modal-heading win">LEVEL<br>COMPLETE!</h2>
      <div class="result-hearts">${heartsMarkup(state.hearts)}</div>
      <div class="modal-stack">
        <button class="modal-green" id="next-level">${icon('arrow')}<span>${nextLabel}</span>${nextBadge}</button>
        <button class="modal-btn" id="win-levels">${icon('grid','grid-icon')}<span>Levels</span></button>
        <div class="modal-btn-row">
          <button class="modal-btn" id="win-retry">${icon('restart')}<span>Retry</span></button>
          <button class="modal-btn" id="win-home">${icon('home')}<span>Home</span></button>
        </div>
      </div>
      <div id="ad-banner" class="ad-banner" hidden aria-label="Advertisement"></div>
    </div>
  `,{closable:false,dismissible:false});
  attachBanner('results');
  $('next-level').onclick=nextPuzzle;
  $('win-levels').onclick=()=>showLevels();
  $('win-retry').onclick=()=>{closeModal();startLevel(state.level.number,state.level.custom?state.level:null);};
  $('win-home').onclick=showHome;
}

function showOutOfLives(){
  const totalSeconds=5;
  const radius=47,circumference=2*Math.PI*radius;
  showModal(`
    <div class="modal-center">
      <h2 id="modal-title" class="modal-heading danger">OUT OF LIVES!</h2>
      <div class="countdown-wrap" aria-label="Revive countdown">
        <svg class="countdown-svg" viewBox="0 0 120 120" aria-hidden="true">
          <circle class="countdown-ring-bg" cx="60" cy="60" r="${radius}"/>
          <circle class="countdown-ring-fill" id="revive-ring" cx="60" cy="60" r="${radius}" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="0"/>
          <circle class="countdown-ring-border" cx="60" cy="60" r="54"/>
          <circle class="countdown-ring-border" cx="60" cy="60" r="40"/>
        </svg>
        <span class="countdown-num" id="revive-countdown">${totalSeconds}</span>
      </div>
      <div class="modal-stack">
        <button class="modal-primary" id="reward-revive">${icon('video','modal-video-icon')}<span>Revive Now</span></button>
      </div>
      <button class="modal-text-btn" id="revive-skip">No Thanks</button>
    </div>
  `,{closable:false,dismissible:false});

  $('reward-revive').onclick=rewardRevive;
  $('revive-skip').onclick=()=>{stopReviveCountdown();showGameOver();};

  let remainingMs=totalSeconds*1000;
  const stepMs=100;
  reviveTimer=setInterval(()=>{
    remainingMs-=stepMs;
    const ring=$('revive-ring'),num=$('revive-countdown');
    if(!ring||!num){stopReviveCountdown();return;}
    const frac=Math.max(0,remainingMs/(totalSeconds*1000));
    ring.style.strokeDashoffset=String((1-frac)*circumference);
    num.textContent=String(Math.max(1,Math.ceil(remainingMs/1000)));
    if(remainingMs<=0){
      stopReviveCountdown();
      showGameOver();
    }
  },stepMs);
}

function showGameOver(){
  showModal(`
    <div class="modal-center">
      <h2 id="modal-title" class="modal-heading danger">GAME OVER</h2>
      <div class="result-hearts compact-below">${heartsMarkup(0)}</div>
      <p class="modal-subtitle">Out of lives</p>
      <div class="modal-stack">
        <button class="modal-primary" id="retry-level">${icon('restart')}<span>Try Again</span></button>
        <button class="modal-btn" id="lost-home">${icon('home')}<span>Home</span></button>
      </div>
    </div>
  `,{closable:false,dismissible:false});
  $('retry-level').onclick=()=>{closeModal();startLevel(state.level.number,state.level.custom?state.level:null);};
  $('lost-home').onclick=showHome;
}

function showLost(){
  if(ads.rewardAllowed('revive',adContext()))showOutOfLives();
  else showGameOver();
}

function hint(){
  if(isBusy()||modal.open)return;
  if(!state.hints&&ads.rewardAllowed('hint',adContext())){showHintReward();return;}
  const arrow=state.hint();
  if(!arrow){message('All hints used. Look for a clear path to the edge.');return;}
  syncBoardProgress();
  hintsUsed++;playtest.record('hint_used',{attempt:attemptId,level:state.level.number});
  sound('tap');renderer.highlight(arrow.id);updateUI();message('This one has a little room to move.',3000);
}

function showHintReward(){
  showModal(`
    <div class="modal-center">
      <h2 id="modal-title" class="modal-heading">NEED A HINT?</h2>
      <p class="modal-caption">Free hints are used up. Watch a short ad to get +1 hint.</p>
      <div class="modal-stack">
        <button class="modal-primary" id="reward-hint">${icon('video','modal-video-icon')}<span>Get Hint</span></button>
      </div>
      <button class="modal-text-btn" id="skip-hint-ad">No Thanks</button>
    </div>
  `,{closable:false,dismissible:true});
  $('skip-hint-ad').onclick=closeModal;
  $('reward-hint').onclick=async()=>{
    const current=state;closeModal();
    const result=await ads.reward('hint',adContext(),()=>{if(state===current&&!state.won&&!state.lost){state.hints++;syncBoardProgress();}});
    updateUI();if(result.rewarded)hint();else message('No reward earned. You can keep playing.');
  };
}

async function rewardRevive(){
  stopReviveCountdown();
  const current=state;closeModal();
  const result=await ads.reward('revive',adContext(),()=>{if(state===current&&state.lost){state.hearts=1;outcomeLogged=false;syncBoardProgress();}});
  updateUI();
  if(result.rewarded){playtest.record('revived',{attempt:attemptId,level:state.level.number});message('One more heart. Take your time.');}
  else showGameOver();
}

function toggleSound(){
  if(adBusy)return;
  progress.sound=!progress.sound;
  persist();
  updateSoundButton();
  if(progress.sound)sound('tap');
}

function toggleVibration(){
  if(adBusy)return;
  progress.vibration=!progress.vibration;
  persist();
  updateVibrateButton();
  if(progress.vibration)haptic(12);
}

function toggleGuides(){if(adBusy)return;progress.guides=!progress.guides;persist();renderer.setGuides(progress.guides);updateUI();message(progress.guides?'Follow the dotted lines to the edge.':'A little less clutter.');}
function undo(){if(isBusy()||modal.open)return;if(state.undo()){syncBoardProgress();renderer.render(state,progress.guides);updateUI();message('One step back. A fresh perspective.');}}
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
$('sound-button').onclick=toggleSound;
$('home-sound-button').onclick=toggleSound;
$('home-vibrate-button').onclick=toggleVibration;
$('home-play').onclick=()=>hideHome(true);
$('home-levels').onclick=()=>showLevels();
$('guides-button').onclick=toggleGuides;
$('hint-button').onclick=hint;
$('settings-button').onclick=()=>{if(!adBusy)showSettings();};
$('level-title').onclick=()=>{if(!isBusy())showLevels();};
$('fit-button').onclick=()=>{if(adBusy)return;renderer.fit();renderer.clearHighlight();const board=$('board');if(!reducedMotion()){board.classList.remove('fit-pulse');void board.getBoundingClientRect();board.classList.add('fit-pulse');}message('Everything in view. A fresh perspective.');};
$('modal-close').onclick=closeModal;
$('board-finish-action').onclick=()=>state.won?nextPuzzle():startLevel(state.level.number,state.level.custom?state.level:null);
modal.addEventListener('close',stopReviveCountdown);
modal.addEventListener('click',e=>{if(e.target===modal&&modalDismissible){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
document.addEventListener('keydown',e=>{
  if(adBusy||modal.open||playLayout.classList.contains('home-mode')||e.ctrlKey||e.metaKey||e.altKey||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
  if(e.key.toLowerCase()==='g'){e.preventDefault();toggleGuides();}
  if(e.key.toLowerCase()==='h'){e.preventDefault();hint();}
  if(e.key.toLowerCase()==='u'){e.preventDefault();undo();}
  if(e.key.toLowerCase()==='m'){e.preventDefault();toggleSound();}
});
const customId=new URLSearchParams(location.search).get('custom');
if(customId){try{startLevel(0,loadPlayableCustom(customId));}catch(error){startLevel(progress.level,null,{stayHome:true});showHome();message(error.message,4000);}}
else{startLevel(progress.level,null,{stayHome:true,restore:progress.board?.level===progress.level?progress.board:null});showHome();}
