// AUTO-SYNCED from packages/core/paper-game.js — edit the source in packages/ and run "npm run sync".
import { gameHapticsSupported, settingsControlIcon, initGameShell, addGameThemeSetting, addGamePlayServiceSettings, createPlayServicesSync, renderCampaignPicker, bindCampaignPicker, createHintBank, writeGameSave } from './game-shell.js';
import {BoardRenderer,el} from './renderer.js';
import {createGameAdController} from './ads.js';
import {AttributionService} from './attribution.js';
import {createPlatformRuntime} from './platform.js';
import {PlaytestLog} from './telemetry.js';
import {PLATFORM_CONFIG} from './platform-config.js';

export const PAPER_PITCH=46;
export const PAPER_MARGIN=46;
export const paperPoint=(x,y)=>[PAPER_MARGIN+x*PAPER_PITCH,PAPER_MARGIN+y*PAPER_PITCH];

// The drag enters through the same camera gesture hook as Unzip It. A drag
// starting on the empty board still belongs to the shared camera.
export class PaperGameBoard extends BoardRenderer {
  constructor(svg,commit){
    super(svg,{showGrid:false});
    this.commit=commit;
    this.onSfx=null;
    this.onMessage=null;
    this.onWin=null;
    this.isAnimating=false;
    this.defs=el('defs');
    this.surface=el('g',{class:'game-surface'});
    svg.prepend(this.defs);
    svg.append(this.surface);
    this.onPiecePointerDown=event=>{
      if(this.isAnimating||this.pointers.size>=2)return true;
      if(this.drag){
        if(!this.cameraGesturesEnabled||event.pointerType!=='touch'||this.drag.pointer===event.pointerId)return true;
        const {pointer,screen}=this.drag;
        this.cancelDrag();
        this.pointers.set(pointer,screen);
        return false;
      }
      if(this.pointers.size)return false;
      const point=this.worldPoint(event.clientX,event.clientY);
      const drag=this.pick(point,event);
      if(!drag)return false;
      // The SVG stays mounted while the playfield is repainted during a touch.
      svg.setPointerCapture(event.pointerId);
      this.hint=null;
      this.drag={...drag,pointer:event.pointerId,screen:{x:event.clientX,y:event.clientY}};
      return true;
    };
    this.win=svg.ownerDocument.defaultView;
    this.win.addEventListener('pointermove',event=>{
      if(this.drag?.pointer!==event.pointerId)return;
      if(this.inputLocked||this.isAnimating||event.pointerType==='mouse'&&!event.buttons){this.cancelDrag();return;}
      this.drag.screen={x:event.clientX,y:event.clientY};
      this.follow(this.worldPoint(event.clientX,event.clientY));
    });
    this.win.addEventListener('pointerup',event=>{
      if(this.drag?.pointer!==event.pointerId)return;
      if(!this.inputLocked&&!this.isAnimating)this.follow(this.worldPoint(event.clientX,event.clientY));
      const drag=this.drag;
      this.drag=null;
      this.release(drag);
      this.draw();
    });
    this.win.addEventListener('pointercancel',event=>{if(this.drag?.pointer===event.pointerId)this.cancelDrag();});
    this.win.addEventListener('blur',()=>this.cancelDrag());
    svg.addEventListener('touchmove',event=>{
      if(this.drag&&event.cancelable)event.preventDefault();
    },{passive:false});
  }
  cancelDrag(){
    if(!this.drag&&!this.keyboard)return;
    this.drag=null;
    this.keyboard=null;
    if(this.state)this.draw();
  }
  load(state){
    this.state=state;
    this.drag=this.keyboard=this.hint=null;
    this.cameraGesturesEnabled=Math.max(state.level.cols,state.level.rows)>=8;
    this.pointers.clear();
    this.pinch=null;
    this.svg.classList.remove('panning');
    this.width=(state.level.cols-1)*PAPER_PITCH+PAPER_MARGIN*2;
    this.height=(state.level.rows-1)*PAPER_PITCH+PAPER_MARGIN*2;
    this.camera.reset(this.width,this.height);
    this.applyCamera();
    this.draw();
  }
  paint(nodes){
    const focused=this.svg.contains(document.activeElement)?document.activeElement.dataset.focus:null;
    this.surface.replaceChildren(...nodes);
    if(focused)this.surface.querySelector(`[data-focus="${focused}"]`)?.focus({preventScroll:true});
  }
  showHint(hint){this.hint=hint;this.draw();}
}

function paperStarTargets(level){
  const par=level.metrics.distance??level.pairs.length;
  const three=par+(level.number<=5?3:level.number<=12?2:level.number<=24?1:0);
  return {three,two:three+Math.max(2,Math.ceil(par/3))};
}

export function paperStarsEarned(level,moves){
  const {three,two}=paperStarTargets(level);
  return moves<=three?3:moves<=two?2:1;
}

export function startPaperGame({id,levels,State,View,rules,campaignRevision=1,previousBoardFits=()=>false,maxHints=3,rewardHints=maxHints}) {
  const $=id=>document.getElementById(id);
  const layout=document.querySelector('.play-layout'), modal=$('modal');
  const storageKey=`bluhook-${id}-progress-v1`;
  let saved={};
  try { saved=JSON.parse(localStorage.getItem(storageKey))??{}; } catch {}
  const resumeBoard=saved.campaignRevision===campaignRevision||
    saved.campaignRevision===campaignRevision-1&&Number.isInteger(saved.number)&&previousBoardFits(levels[saved.number-1]);
  const completed=Number.isInteger(saved.completed)?Math.min(levels.length,Math.max(0,saved.completed)):0;
  const stars={};
  for(const [key,count] of Object.entries(saved.stars??{})){
    const n=Number(key);
    if(Number.isInteger(n)&&n>=1&&n<=completed&&Number.isInteger(count)&&count>=1&&count<=3)stars[n]=count;
  }
  const progress={completed,stars,sound:saved.sound!==false,vibration:saved.vibration!==false,zoomTutorialSeen:saved.zoomTutorialSeen===true};
  const unlock=()=>Math.min(levels.length,progress.completed+1);
  let number=Number.isInteger(saved.number)&&saved.number>=1&&saved.number<=unlock()?saved.number:unlock();
  if(saved.board===null&&number===completed)number=unlock();
  const hintBank=createHintBank({
    maxHints,
    rewardGrant:rewardHints,
    read:()=>({hints:saved.hints,hintHalf:saved.hintHalf}),
  });
  let state,attempt=0,attemptId,winCredited=false,adBusy=false,finishing=false,messageTimer,audio;
  let inHome=true, modalCanClose=true;
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const icon=(name,cls='')=>`<svg aria-hidden="true"${cls?` class="${cls}"`:''}><use href="#i-${name}"/></svg>`;
  const challengeBadge=(difficulty,id)=>['Hard','Very Hard'].includes(difficulty)?
    `<span id="${id}" class="next-diff-badge" data-difficulty="${difficulty.toLowerCase().replace(' ','-')}">${icon('flame')}<span>${difficulty}</span></span>`:'';
  const homePlay=$('home-play');
  const starRow=count=>`<span class="score-stars" role="img" aria-label="${count} of 3 stars">${[1,2,3].map(n=>
    `<svg viewBox="0 0 24 24" aria-hidden="true" class="${n<=count?'earned':''}"><path d="m12 2.5 3.1 6.1 6.9 1-5 4.9 1.2 6.9-6.2-3.2-6.2 3.2 1.2-6.9-5-4.9 6.9-1Z"/></svg>`).join('')}</span>`;
  const fit=()=>{board.cancelDrag();board.fit();};
  const toolbar=layout.querySelector('.game-toolbar'),fitButton=$('fit-button');
  const moveScore=document.createElement('span');
  moveScore.className='move-score';
  $('level-title').after(moveScore);
  const gestureTip=document.createElement('div');
  gestureTip.className='board-gesture-tip';
  gestureTip.setAttribute('role','status');
  gestureTip.hidden=true;
  $('board-wrap').append(gestureTip);
  let gestureTimer;
  const log=new PlaytestLog(undefined,`${id}-playtest-v1`);
  const attribution=new AttributionService(PLATFORM_CONFIG.attribution);
  const board=new View($('board'),(...move)=>{
    if(!state||inHome||modal.open||finishing||adBusy||state.won||!state.commit(...move))return false;
    board.hint=null;
    didMove('play');
    return true;
  });
  const SFX={
    tick:{freqs:[620],gain:0.022,dur:0.055},
    connect:{freqs:[587,784],gain:0.045,dur:0.14},
    relay:{freqs:[740],gain:0.038,dur:0.12},
    dispatch:{freqs:[523,659,880],gain:0.048,dur:0.16},
    bump:{freqs:[180],gain:0.045,dur:0.11}
  };
  board.onSfx=kind=>{const cue=SFX[kind];if(cue)sound(cue.freqs,cue);};
  board.onMessage=copy=>message(copy);
  const context=()=>({level:number,attempt:attemptId,custom:false,visible:!document.hidden});
  const platform=createPlatformRuntime({config:PLATFORM_CONFIG,attribution,
    externalProvider:globalThis.ArrowEscapeAdProvider??null,
    onAudioSuspend:()=>audio?.suspend?.(),
    onAudioResume:()=>{if(progress.sound&&!adBusy&&!platform.adapter?.isAudioMuted?.())audio?.resume?.();},
    onBackButton:()=>{
      if(adBusy||finishing)return true;
      if(modal.open){if(modalCanClose)close();return true;}
      if(!inHome){setHome(true);return true;}
      return false;
    }});
  const ads=createGameAdController(platform,{attribution,
    onPause:()=>{adBusy=true;board.cancelDrag();close();audio?.suspend?.();update();},
    onResume:()=>{adBusy=false;if(progress.sound&&!platform.adapter?.isAudioMuted?.())audio?.resume?.();update();},
    onEvent:(type,detail)=>log.record(type,{...detail,attempt:attemptId})});
  ads.subscribe?.(()=>{if(state)update();});
  const playServices=createPlayServicesSync(platform,{
    ads,
    cloudKey:storageKey,
    readLocal:()=>({...progress,number,hints:hintBank.count(),hintHalf:hintBank.half()}),
    applyMerged:merged=>{
      progress.completed=Math.max(progress.completed,merged.completed??0);
      Object.assign(progress.stars,merged.stars??{});
      if(Number.isInteger(merged.hints))hintBank.syncFrom(merged);
      save();update();
    }
  });

  function save(){
    writeGameSave(storageKey,{...progress,campaignRevision,number,hints:hintBank.count(),hintHalf:hintBank.half(),board:state.won?null:state.snapshot()});
  }
  function sound(frequencies,{gain:peak=0.045,dur=0.14}={}){
    if(!progress.sound||adBusy||platform.adapter?.isAudioMuted?.())return;
    try {
      audio??=new (window.AudioContext||window.webkitAudioContext)();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      for(const [i,frequency] of frequencies.entries()){
        const now=audio.currentTime+i*.07,osc=audio.createOscillator(),gain=audio.createGain();
        osc.type='triangle';osc.frequency.value=frequency;
        gain.gain.setValueAtTime(.0001,now);
        gain.gain.linearRampToValueAtTime(peak,now+.01);
        gain.gain.exponentialRampToValueAtTime(.0001,now+dur);
        osc.connect(gain).connect(audio.destination);osc.start(now);osc.stop(now+dur+.015);
      }
    }catch {}
  }
  function message(copy){
    clearTimeout(messageTimer);
    if(copy)gestureTip.hidden=true;
    $('board-message').textContent=copy??'';
    $('board-message').classList.toggle('visible',Boolean(copy));
    if(copy)messageTimer=setTimeout(()=>$('board-message').classList.remove('visible'),3600);
  }
  function showCameraTutorial(){
    if(inHome||state.won||progress.zoomTutorialSeen||!board.cameraGesturesEnabled)return;
    message(null);
    const glove=`<svg viewBox="0 0 30 36" aria-hidden="true"><path d="M8 19V6a3 3 0 0 1 6 0v10a3 3 0 0 1 5 -1 3 3 0 0 1 5 2c2 0 4 2 4 4v4l-4 7H11l-8-9a3 3 0 0 1 5-4Z"/><path d="M11 32h13v3H11zM14 19v4m5-4v4m5-3v4"/></svg>`;
    gestureTip.innerHTML=`<div class="board-gesture-hands">${glove}${glove}</div><strong>Pinch or scroll to zoom</strong><small>Drag empty space to move. Tap Fit to reset.</small>`;
    gestureTip.hidden=false;
    gestureTimer=setTimeout(()=>{gestureTip.hidden=true;},5500);
    progress.zoomTutorialSeen=true;
    save();
  }
  function update(){
    board.inputLocked=inHome||adBusy||modal.open||finishing||state.won;
    if(fitButton)fitButton.hidden=!board.cameraGesturesEnabled;
    toolbar.style.setProperty('--tool-count',toolbar.querySelectorAll('button:not([hidden])').length);
    document.documentElement.classList.toggle('reduced-motion',reduced());
    $('level-number').textContent=String(number).padStart(2,'0');
    $('difficulty').textContent=state.level.difficulty;
    $('difficulty').hidden=false;
    moveScore.textContent=`${state.moves} ${state.moves===1?'move':'moves'} · 3★ at ${paperStarTargets(state.level).three}`;
    if(inHome){
      homePlay.querySelector('#home-play-difficulty')?.remove();
      homePlay.insertAdjacentHTML('beforeend',challengeBadge(levels[(state.won?unlock():number)-1].difficulty,'home-play-difficulty'));
    }
    $('level-title').dataset.difficulty=state.level.difficulty.toLowerCase().replaceAll(' ','-');
    $('level-title').style.setProperty('--progress',`${Math.round(state.progress*100)}%`);
    $('level-title').disabled=adBusy||finishing;
    $('undo-button').disabled=adBusy||finishing||state.won||!state.history.length;
    const hints=hintBank.count();
    const reward=!hints&&ads.rewardAllowed('hint',context());
    $('hint-count').textContent=reward?'Ad':String(hints);
    $('hint-button').disabled=adBusy||finishing||state.won||!hints&&!reward;
    $('hint-button').setAttribute('aria-label',reward?`Watch an ad for ${rewardHints} hints`:`Hint, ${hints} remaining`);
    for(const id of ['sound-button','home-sound-button']){
      $(id).setAttribute('aria-pressed',String(progress.sound));
      $(id).innerHTML=icon(progress.sound?'sound-hud':'muted');
    }
    const vibrationButton=$('home-vibrate-button');
    vibrationButton.setAttribute('aria-pressed',String(progress.vibration));
    vibrationButton.innerHTML=icon(progress.vibration?'vibrate-hud':'vibrate-off-hud');
    vibrationButton.hidden=!gameHapticsSupported();
    $('setting-sound')?.setAttribute('aria-checked',String(progress.sound));
    $('setting-vibration')?.setAttribute('aria-checked',String(progress.vibration));
    $('board-finish').hidden=!state.won||finishing||modal.open;
  }
  function open(html,{wide=false,closable=true}={}){
    board.cancelDrag();
    gestureTip.hidden=true;
    modalCanClose=closable;
    modal.classList.toggle('modal-wide',wide);
    $('modal-close').hidden=!closable;
    $('modal-content').innerHTML=html;
    if(!modal.open)modal.showModal();
    const card=modal.querySelector('.modal-card');
    if(card)card.scrollTop=0;
    update();
  }
  function close(){
    if(modal.open)modal.close();
    if(state)update();
  }
  function setHome(active){
    close();
    inHome=active;
    layout.classList.toggle('home-mode',active);
    $('home-screen').hidden=!active;
    $('board-wrap').inert=active;
    board.cancelDrag();
    board.fit();
    if(!active&&!state.won)message(state.level.lesson);
    update();
    if(active)gestureTip.hidden=true;
    else showCameraTutorial();
  }
  function load(next,restore){
    close();
    clearTimeout(gestureTimer);
    gestureTip.hidden=true;
    number=next;
    winCredited=false;
    state=new State(levels[next-1],restore);
    attemptId=`${Date.now()}-${++attempt}`;
    board.load(state);
    platform.adapter.levelStart(number);
    platform.analytics.trackProgression('Start',number);
    log.record('level_start',{attempt:attemptId,level:number,metrics:state.level.metrics});
    message(inHome?null:state.level.lesson);
    save();update();
    showCameraTutorial();
  }
  function didMove(kind){
    log.record('move',{attempt:attemptId,level:number,kind,moves:state.moves});
    if(progress.vibration&&gameHapticsSupported()&&!reduced())platform.adapter.haptic('subtle').then(handled=>{if(!handled)navigator.vibrate?.(7);}).catch(()=>{});
    if(state.won){
      finishing=true;
      board.onWin?.();
      progress.completed=Math.max(progress.completed,number);
      stars[number]=Math.max(stars[number]??0,paperStarsEarned(state.level,state.moves));
      if(!winCredited){
        winCredited=true;
        hintBank.onLevelComplete();
        playServices.onLevelWin({
          level:number,
          score:paperStarsEarned(state.level,state.moves),
          completedCount:progress.completed,
          reviewKey:`bluhook-${id}-review-v1`
        });
      }
      ads.noteWin(number);
      platform.adapter.levelComplete(number);
      platform.analytics.trackProgression('Complete',number,{score:state.moves});
      log.record('level_complete',{attempt:attemptId,level:number,moves:state.moves});
      sound([523,659,784]);
      setTimeout(()=>{finishing=false;results();},reduced()?80:420);
    }else sound([kind==='undo'?438:550]);
    save();update();
  }
  async function next(){
    if(adBusy||finishing)return;
    if(number===levels.length){levelPicker();return;}
    close();
    finishing=true;update();
    await ads.betweenLevels({...context(),transition:'level_complete'});
    finishing=false;
    load(number+1);
  }
  function results(){
    const moves=state.moves;
    const earned=paperStarsEarned(state.level,moves);
    const target=paperStarTargets(state.level).three;
    const nextBadge=challengeBadge(levels[number]?.difficulty,'next-level-difficulty');
    open(`<div class="modal-center"><h2 id="modal-title" class="modal-heading win">LEVEL<br>COMPLETE!</h2>
      ${starRow(earned)}
      <p class="modal-caption">Level ${String(number).padStart(2,'0')} · ${moves} ${moves===1?'move':'moves'}${earned===3?'':` · 3 stars in ${target}`}</p>
      <div class="modal-stack"><button id="next-level" class="modal-green">${icon('arrow')}<span>${number===levels.length?'Explore Levels':'Next Level'}</span>${nextBadge}</button>
      <button id="win-levels" class="modal-btn">${icon('grid','grid-icon')}<span>Levels</span></button>
      <div class="modal-btn-row"><button id="win-retry" class="modal-btn">${icon('restart')}<span>Replay</span></button><button id="win-home" class="modal-btn">${icon('home')}<span>Home</span></button></div></div>
      <div id="ad-banner" class="ad-banner" hidden aria-label="Advertisement"></div></div>`,{closable:false});
    const slot=$('ad-banner');
    if(slot)slot.hidden=!ads.mountBanner(slot,{...context(),screen:'results'});
    $('next-level').onclick=next;
    $('win-levels').onclick=()=>levelPicker();
    $('win-retry').onclick=()=>load(number);
    $('win-home').onclick=()=>{setHome(true);load(unlock());};
  }
  function levelPicker(page, focusPage = false){
    open(renderCampaignPicker({page, total: levels.length, unlocked: unlock(), current: number, banner: true, level(n){
      const score=stars[n];
      return {difficulty: levels[n-1].difficulty, completed: n<=progress.completed,
        detail: score ? ', '+score+' of 3 stars' : '', result: score ? starRow(score) : ''};
    }}),{wide:true});
    bindCampaignPicker($('modal-content'), n=>{ load(n);setHome(false); }, target=>levelPicker(target,true),focusPage);
    const slot=$('ad-banner');
    slot.hidden=!ads.mountBanner(slot,{...context(),screen:'levels'});
  }

  function settings(){
    if (inHome) {
      open(`<h2 id="modal-title" class="modal-heading">SETTINGS</h2>
      <div class="settings-toggles">
        <div class="setting-row">
          <span class="setting-label">${settingsControlIcon('sound')}<span>Sound</span></span>
          <button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button>
        </div>
      </div>
      <div class="modal-stack">
        <button id="settings-how" class="modal-btn">${icon('help')}<span>How to Play</span></button>
      </div>`);
      $('setting-sound').onclick=toggleSound;
      addGameThemeSetting($('modal-content').querySelector('.settings-toggles'));
      $('settings-how').onclick=()=>open(`<h2 id="modal-title" class="modal-heading">HOW TO PLAY</h2>
        <ol class="instruction-list">${rules.map((rule,i)=>`<li><span>${i+1}</span><div><small>${rule}</small></div></li>`).join('')}</ol>
        <button class="modal-primary" id="rules-done">Got it</button>`);
      return;
    }
    open(`<h2 id="modal-title" class="modal-heading">SETTINGS</h2>
    <div class="settings-toggles">
      <div class="setting-row">
        <span class="setting-label">${settingsControlIcon('sound')}<span>Sound</span></span>
        <button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button>
      </div>
      <div class="setting-row" ${gameHapticsSupported()?'':'hidden'}>
        <span class="setting-label">${settingsControlIcon('vibration')}<span>Vibration</span></span>
        <button id="setting-vibration" class="switch" role="switch" aria-label="Vibration" aria-checked="${progress.vibration}"></button>
      </div>
    </div>
    <div class="modal-stack">
      <button id="settings-levels" class="modal-btn">${icon('grid')}<span>Levels</span></button>
      <button id="settings-restart" class="modal-btn">${icon('restart')}<span>Restart</span></button>
      <button id="settings-home" class="modal-btn">${icon('home')}<span>Home</span></button>
      <button id="settings-how" class="modal-btn">${icon('help')}<span>How to Play</span></button>
    </div>`);
    $('setting-sound').onclick=toggleSound;
    addGameThemeSetting($('modal-content').querySelector('.settings-toggles'));
    addGamePlayServiceSettings($('modal-content').querySelector('.modal-stack'),platform,{onStatus:msg=>{close();message(msg);}});
    $('setting-vibration').onclick=toggleVibration;
    $('settings-levels').onclick=()=>levelPicker();
    $('settings-restart').onclick=restart;
    $('settings-home').onclick=()=>setHome(true);
    $('settings-how').onclick=()=>open(`<h2 id="modal-title" class="modal-heading">HOW TO PLAY</h2>
      <ol class="instruction-list">${rules.map((rule,i)=>`<li><span>${i+1}</span><div><small>${rule}</small></div></li>`).join('')}</ol>
      <button class="modal-primary" id="rules-done">Got it</button>`);
  }
  function restart(){
    open(`<h2 id="modal-title" class="modal-heading">RESTART?</h2>
      <p class="modal-caption">Reset Level ${String(number).padStart(2,'0')} to the start.</p>
      <div class="modal-stack">
        <button id="restart-confirm" class="modal-primary">${icon('restart')}Restart</button>
        <button id="restart-cancel" class="modal-btn">Cancel</button>
      </div>`);
    $('restart-confirm').onclick=()=>load(number);
    $('restart-cancel').onclick=settings;
  }
  function rulesDone(event){
    if(event.target.closest('#rules-done'))close();
  }
  function hint(){
    if(inHome||modal.open||state.won||adBusy||finishing)return;
    if(!hintBank.count()){
      if(!ads.rewardAllowed('hint',context()))return;
      open(`<h2 id="modal-title" class="modal-heading">NEED HINTS?</h2><p class="modal-caption">Watch an ad for ${rewardHints} hints.</p>
        <button id="reward-hint" class="modal-primary">${icon('video')}Get +${rewardHints} Hints</button>`);
      $('reward-hint').onclick=async()=>{
        const targetAttempt=attemptId;
        close();
        const result=await ads.reward('hint',context(),()=>{
          const sameAttempt=attemptId===targetAttempt&&!state.won;
          const option=sameAttempt?state.nextHint():null;
          hintBank.grantAdAndConsume({activate:Boolean(option)});
          if(option){board.showHint(option);sound([660]);log.record('hint_used',{attempt:attemptId,level:number});}
          save();
        });
        if(result.rewarded)update();
        else update();
      };
      return;
    }
    const option=state.nextHint();
    if(!option){message('Undo a move or restart to try another route.');return;}
    hintBank.consume();board.showHint(option);sound([660]);save();update();
    log.record('hint_used',{attempt:attemptId,level:number});
  }
  function undo(){
    if(inHome||modal.open||adBusy||finishing||state.won)return;
    board.cancelDrag();
    if(state.undo()){board.hint=null;board.draw();didMove('undo');}
  }
  function toggleSound(){if(!adBusy){progress.sound=!progress.sound;save();update();if(progress.sound)sound([520]);}}
  function toggleVibration(){if(!adBusy){progress.vibration=!progress.vibration;save();update();}}
  $('home-play').onclick=()=>{if(state.won)load(unlock());setHome(false);sound([440,550]);};
  $('home-levels').onclick=$('level-title').onclick=()=>levelPicker();
  $('home-settings').onclick=settings;
  initGameShell();
  $('settings-button').onclick=()=>{if(!adBusy&&!finishing)settings();};
  $('sound-button').onclick=$('home-sound-button').onclick=toggleSound;
  $('home-vibrate-button').onclick=toggleVibration;
  $('hint-button').onclick=hint;
  $('undo-button').onclick=undo;
  $('fit-button')?.addEventListener('click',fit);
  $('modal-close').onclick=close;
  $('board-finish-action').onclick=next;
  modal.addEventListener('cancel',event=>{event.preventDefault();if(modalCanClose)close();});
  $('modal-content').addEventListener('click',rulesDone);
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||inHome||modal.open||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key.toLowerCase()==='h')hint();
    if(event.key.toLowerCase()==='u')undo();
  });
  const restoreAttempt=resumeBoard&&saved.number===number;
  load(number,restoreAttempt?saved.board:null);
  setHome(true);
  const splash=$('tbh-splash');
  if(reduced())splash.hidden=true;
  else setTimeout(()=>{splash.classList.add('dissolving');setTimeout(()=>{splash.hidden=true;},660);},580);
  platform.start();
}
