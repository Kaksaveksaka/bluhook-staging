import { gameHapticsSupported, settingsControlIcon, initGameShell, createRewardedSkip, addGameThemeSetting, addGamePlayServiceSettings, createPlayServicesSync, renderCampaignPicker, bindCampaignPicker, creditHintOnLevelComplete } from './game-shell.js';
import {ZipperState} from './zipper.js';
import {generateLevel,levelConfig,CAMPAIGN_SIZE} from './levels.js';
import {CAMPAIGN_VERSION} from './progression.js';
import {AdsController} from './ads.js';
import {PLATFORM_CONFIG} from './platform-config.js';
import {AttributionService} from './attribution.js';
import {createPlatformRuntime} from './platform.js';
import {PlaytestLog} from './telemetry.js';
import {loadPlayableCustom} from './custom-levels.js';
import {ZipperRenderer} from './zipper-renderer.js';
import {loadProgress,saveProgress,ZIP_PROGRESS_KEY} from './storage.js';

const $=id=>document.getElementById(id);
const playLayout=document.querySelector('.play-layout');
const icon=(name,cls='')=>`<svg${cls?` class="${cls}"`:''} aria-hidden="true"><use href="#i-${name}"/></svg>`;
const difficultyKey=label=>String(label||'Easy').toLowerCase().replace(/\s+/g,'-');
let progress=loadProgress(undefined,ZIP_PROGRESS_KEY),state,messageTimer,reviveTimer=null,homeHideTimer=null,fitCueTimer=null,fitCueHideTimer=null,fitCueCount=0,fitCueDismissed=false,modalDismissible=true,audioContext,zipGrain,lastZipSlide=-Infinity,adBusy=false,attemptSerial=0,attemptId,attemptStartedAt=0,moveCount=0,hintsUsed=0,outcomeLogged=false;
const FIT_CUE_DELAY_MS=3500,FIT_CUE_REPEAT_MS=11000,FIT_CUE_DURATION_MS=2600,FIT_CUE_MAX=2;
const inFlight=new Set(),escapePromises=new Map();
let finishing=false,foulInFlight=false,deleteArmed=false;
const isBusy=()=>inFlight.size>0||adBusy||finishing;
const renderer=new ZipperRenderer($('board'));
renderer.onCameraChange=()=>scheduleFitCue();
const modal=$('modal');
const reducedMotion=()=>progress.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;

const playtest=new PlaytestLog(undefined,'unzip-it-playtest-v1');
const attribution=new AttributionService(PLATFORM_CONFIG.attribution);
function handleBackButton(){
  if(adBusy||finishing||foulInFlight)return true;
  if(modal.open){if(modalDismissible)closeModal();return true;}
  if(deleteArmed){setDeleteMode(false);return true;}
  if(!playLayout.classList.contains('home-mode')){showHome();return true;}
  return false;
}
const platform=createPlatformRuntime({
  config:PLATFORM_CONFIG,
  attribution,
  externalProvider:globalThis.ArrowEscapeAdProvider??null,
  onAudioSuspend:()=>audioContext?.suspend?.(),
  onAudioResume:()=>{if(progress.sound&&!adBusy&&!platform.adapter?.isAudioMuted?.())audioContext?.resume?.();},
  onBackButton:handleBackButton
});
const ads=new AdsController({provider:platform.adProvider,attribution,policy:platform.adPolicy,
  onPause: placement => {renderer.cancelPull();adBusy=true;renderer.inputLocked=true;ads.hideBanner();if(placement!=='skip_level')closeModal();audioContext?.suspend?.();updateUI();},
  onResume:()=>{adBusy=false;renderer.inputLocked=false;if(progress.sound&&!platform.adapter?.isAudioMuted?.())audioContext?.resume?.();updateUI();},
  onEvent:(type,detail)=>{
    playtest.record(type,{...detail,attempt:attemptId});
    if(type==='ad_impression')platform.analytics.trackAdEvent('Show',detail.format==='rewarded'?'RewardedVideo':'Interstitial',detail.placement,detail.network??'unknown');
    if(type==='reward_granted')platform.analytics.trackAdEvent('RewardReceived','RewardedVideo',detail.placement,detail.network??'unknown');
  }});
platform.adapter?.onAdStateChanged?.(()=>ads.notifyStateChanged());
ads.subscribe(()=>{if(state)updateUI();});
const playServices=createPlayServicesSync(platform,{
  ads,
  cloudKey:ZIP_PROGRESS_KEY,
  readLocal:()=>progress,
  applyMerged:merged=>{
    Object.assign(progress.completed,merged.completed??{});
    progress.level=Math.max(progress.level,merged.level??1);
    if(Number.isInteger(merged.unlocked))progress.unlocked=Math.max(progress.unlocked??1,merged.unlocked);
    if(Number.isInteger(merged.hints)){progress.hints=Math.min(3,Math.max(0,merged.hints));progress.hintHalf=merged.hintHalf===1?1:0;if(state&&!state.level.custom)state.hints=progress.hints;}
    persist();updateUI();
  }
});
if (PLATFORM_CONFIG.ads?.useTestAds) globalThis.ArrowEscapePlatform = {platform, attribution, ads};
const adContext=()=>({level:state.level.number,custom:!!state.level.custom,attempt:attemptId,visible:!document.hidden});
const rewardedSkip = createRewardedSkip({key: PLATFORM_CONFIG.attribution.storagePrefix + '-skip-streak', ads, total: CAMPAIGN_SIZE,
  onSkip(level) {
    playtest.record('level_skipped', {level, attempt: attemptId});
    platform.analytics.trackDesign('Campaign:LevelSkipped', level);
    progress.unlocked = Math.max(unlockedLevel(), level + 1);
    closeModal();
    startLevel(level + 1);
  }});

function attachBanner(screen){const slot=$('ad-banner');if(!slot)return;slot.hidden=false;slot.hidden=!ads.mountBanner(slot,{...adContext(),screen});}

function stopReviveCountdown(){
  if(reviveTimer){clearInterval(reviveTimer);reviveTimer=null;}
}

function wakeAudio() {
  if(!progress.sound||adBusy||platform.adapter?.isAudioMuted?.())return;
  try {
    audioContext??=new (window.AudioContext||window.webkitAudioContext)();
    if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
    return audioContext;
  }catch {/* Sound is optional when audio output is unavailable. */}
}

function zipperSound(now, teeth, release) {
  if(!release&&now-lastZipSlide<.027)return;
  if(!release)lastZipSlide=now;
  if(!zipGrain){
    const rate=audioContext.sampleRate;
    zipGrain=audioContext.createBuffer(1,Math.ceil(rate*.09),rate);
    const samples=zipGrain.getChannelData(0);
    let body=0;
    for(let i=0;i<samples.length;i++){
      const t=i/rate,noise=Math.random()*2-1;
      body=body*.72+noise*.28;
      const attack=Math.min(1,t/.0014),decay=Math.exp(-t*67);
      samples[i]=(body*.75+(noise-body)*.45)*attack*decay;
    }
  }
  const filter=audioContext.createBiquadFilter(),gain=audioContext.createGain();
  filter.type='bandpass';
  filter.frequency.value=release?1020:teeth>0?2700:1550;
  filter.Q.value=release?.7:.56;
  gain.gain.value=release?.31:.26;
  filter.connect(gain).connect(audioContext.destination);
  const count=release?1:Math.min(5,Math.abs(teeth));
  for(let i=0;i<count;i++){
    const source=audioContext.createBufferSource();
    source.buffer=zipGrain;
    source.playbackRate.value=release?.62:(teeth>0?1.18:.87)+Math.random()*.21;
    source.connect(filter);
    source.start(now+i*.009);
    if(i===count-1)source.onended=()=>{filter.disconnect();gain.disconnect();};
  }
}

function sound(type, teeth=0) {
  if(!wakeAudio())return;
  try {
    const now=audioContext.currentTime;
    if(type==='zip-slide'||type==='zip-release'){
      zipperSound(now,teeth,type==='zip-release');
      return;
    }
    if(type==='ui'||type==='ui-back'||type==='ui-toggle-on'||type==='ui-toggle-off'){
      const osc=audioContext.createOscillator(),gain=audioContext.createGain();
      const [f0,f1,peak]=type==='ui-back'?[460,340,.022]:type==='ui-toggle-on'?[560,780,.025]:type==='ui-toggle-off'?[480,330,.022]:[540,680,.024];
      osc.type='triangle';
      osc.frequency.setValueAtTime(f0,now);
      osc.frequency.exponentialRampToValueAtTime(f1,now+.042);
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.linearRampToValueAtTime(peak,now+.008);
      gain.gain.exponentialRampToValueAtTime(.0001,now+.05);
      osc.connect(gain);gain.connect(audioContext.destination);
      osc.start(now);osc.stop(now+.055);
      return;
    }
    const notes=type==='win'?[523.25,659.25,783.99,1046.5]:type==='blocked'?[175,146.83]:[440];
    notes.forEach((frequency,i)=>{
      const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
      oscillator.type='sine';oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(0,now+i*.085);
      gain.gain.linearRampToValueAtTime(.055,now+i*.085+.015);
      gain.gain.exponentialRampToValueAtTime(.001,now+i*.085+.23);
      oscillator.connect(gain);gain.connect(audioContext.destination);
      oscillator.start(now+i*.085);oscillator.stop(now+i*.085+.25);
    });
  }catch {/* Sound is optional when audio output is unavailable. */}
}
function haptic(pattern,styleOverride=null){
  if(!gameHapticsSupported()||!progress.vibration||reducedMotion())return;
  const style=styleOverride??(Array.isArray(pattern)?'medium':'light');
  platform.adapter.haptic(style).then(handled=>{if(!handled)try{navigator.vibrate?.(pattern);}catch{}}).catch(()=>{try{navigator.vibrate?.(pattern);}catch{}});
}
function uiFeedback(kind='ui'){
  sound(kind);
  haptic(6,'subtle');
}
function stopFitCue(dismiss=false){
  clearTimeout(fitCueTimer);fitCueTimer=null;
  clearTimeout(fitCueHideTimer);fitCueHideTimer=null;
  $('fit-button')?.classList.remove('fit-cue');
  if(dismiss)fitCueDismissed=true;
}
function resetFitCue(){
  fitCueCount=0;fitCueDismissed=false;
  stopFitCue(false);
}
function canPromptFit(){
  return !!(state&&!state.won&&!state.lost&&!adBusy&&!modal.open&&!playLayout.classList.contains('home-mode')&&!fitCueDismissed&&fitCueCount<FIT_CUE_MAX&&!reducedMotion()&&!renderer.isGridFullyVisible());
}
function triggerFitCue(){
  fitCueTimer=null;
  if(!canPromptFit())return;
  const btn=$('fit-button');
  if(!btn)return;
  fitCueCount++;
  btn.classList.remove('fit-cue');
  void btn.offsetWidth;
  btn.classList.add('fit-cue');
  clearTimeout(fitCueHideTimer);
  fitCueHideTimer=setTimeout(()=>{
    btn.classList.remove('fit-cue');
    fitCueHideTimer=null;
    if(canPromptFit())scheduleFitCue(FIT_CUE_REPEAT_MS);
  },FIT_CUE_DURATION_MS);
}
function scheduleFitCue(delay=fitCueCount===0?FIT_CUE_DELAY_MS:FIT_CUE_REPEAT_MS){
  if(!state)return;
  if(renderer.isGridFullyVisible()){
    stopFitCue(fitCueCount>0);
    return;
  }
  if(!canPromptFit()||fitCueTimer||fitCueHideTimer)return;
  fitCueTimer=setTimeout(triggerFitCue,delay);
}
function persist(){saveProgress(progress,undefined,ZIP_PROGRESS_KEY);}
function syncBoardProgress(){
  if(!state||state.level.custom)return;
  progress.hints=Math.min(3,Math.max(0,state.hints));
  if(progress.hints>=3)progress.hintHalf=0;
  if(state.won||state.lost){
    progress.board=null;
  }else{
    progress.board={
      level:state.level.number,
      openingRevision:state.level.openingRevision,
      clearedIds:state.history.map(a=>a.id),
      pulls:[...state.pulls].map(([id,distance])=>[id,distance,state.layers.get(id).cells[0].join(',')]),
      hearts:state.hearts,
      mistakes:state.mistakes,
      hints:state.hints,
      deletes:state.deletes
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
  const supported=gameHapticsSupported();
  btn.hidden=!supported;
  btn.setAttribute('aria-pressed',String(progress.vibration));
  btn.setAttribute('aria-label',progress.vibration?'Disable vibration':'Enable vibration');
  btn.innerHTML=icon(progress.vibration?'vibrate-hud':'vibrate-off-hud');
}

function unlockedLevel(){
  const done=Object.keys(progress.completed).map(Number);
  const maxDone=done.length?Math.max(...done):0;
  return Math.min(CAMPAIGN_SIZE,Math.max(progress.level, progress.unlocked ?? 1, state?.level?.custom?1:(state?.level?.number??1),maxDone+1));
}

function updateProgressPill(){
  const pill=$('level-title');
  if(!pill||!state)return;
  const total=state.level.arrows.length||1;
  const rawPct=Math.min(100,Math.max(0,Math.round((state.cleared/total)*100)));
  // Compensate for the capsule's rounded end-caps before the board is clear.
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
  const hintCountEl=$('hint-count');
  const canRewardHint=!state.hints&&ads.rewardAllowed('hint',adContext());
  const hintLabel=canRewardHint?'Ad':String(state.hints);
  if(hintCountEl.dataset.ready&&hintCountEl.textContent!==hintLabel&&!reducedMotion()){
    hintCountEl.classList.remove('tick');void hintCountEl.offsetWidth;hintCountEl.classList.add('tick');
  }
  hintCountEl.textContent=hintLabel;
  hintCountEl.dataset.ready='1';
  $('hint-button').disabled=isBusy()||(!state.hints&&!canRewardHint)||state.won||state.lost;
  $('hint-button').setAttribute('aria-label',canRewardHint?'Watch an ad for a hint.':`Get a hint. ${state.hints} hints remaining.`);
  if(state.won||state.lost)stopFitCue(true);
  $('level-title').disabled=isBusy();
  $('board-finish').hidden=isBusy()||!(state.won||state.lost);
  $('board-finish-title').textContent=state.won?'Level complete!':'Out of lives.';
  $('board-finish-action').textContent=state.won?'Next Level →':'Try Again ↻';
  const canRewardDelete=!state.deletes&&ads.rewardAllowed('delete',adContext());
  const deleteCount=$('delete-count'),deleteLabel=canRewardDelete?'Ad':String(state.deletes);
  if(deleteCount.dataset.ready&&deleteCount.textContent!==deleteLabel&&!reducedMotion()){
    deleteCount.classList.remove('tick');void deleteCount.offsetWidth;deleteCount.classList.add('tick');
  }
  deleteCount.textContent=deleteLabel;
  deleteCount.dataset.ready='1';
  $('delete-button').disabled=isBusy()||state.won||state.lost||(!state.deletes&&!canRewardDelete);
  $('delete-button').setAttribute('aria-label',canRewardDelete?'Watch an ad for deletes.':`Delete a zipper. ${state.deletes} deletes remaining.`);
}

function startLevel(number,customLevel=null,{stayHome=false,restore=null}={}) {
  renderer.cancelPull();
  setDeleteMode(false);
  stopReviveCountdown();
  resetFitCue();
  if(!stayHome)hideHome(false);
  if(state&&!outcomeLogged)playtest.record('level_abandon',{attempt:attemptId,level:state.level.number,custom:!!state.level.custom,moves:moveCount});
  state=new ZipperState(customLevel??generateLevel(Math.max(1,Math.min(CAMPAIGN_SIZE,number))));
  if(!state.level.custom)state.hints=progress.hints??3;
  if(restore?.openingRevision!==state.level.openingRevision)restore=null;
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
      state.hints=Math.min(3,restore.hints);
      state.deletes=restore.deletes??state.deletes;
      state.pulls=new Map((restore.pulls??[]).filter(([id,,start])=>{
        if(!byId.has(id)||clearedSet.has(id))return false;
        const original=byId.get(id).cells[0].join(',');
        return state.layers.get(id).cells[0].join(',')===(start??original);
      }).map(([id,distance])=>[id,distance]));
    }
  }
  inFlight.clear();escapePromises.clear();
  finishing=false;foulInFlight=false;
  if(!state.level.custom){
    progress.level=state.level.number;
    if(!restore)progress.board=null;
    persist();
  }
  attemptId=`${Date.now().toString(36)}-${++attemptSerial}`;attemptStartedAt=performance.now();moveCount=0;hintsUsed=0;outcomeLogged=false;
  ads.hideBanner();renderer.render(state);
  if(restore&&!state.level.custom)syncBoardProgress();
  if(stayHome)renderer.fitFull();
  delete $('hint-count').dataset.ready;$('hint-count').classList.remove('tick');
  delete $('delete-count').dataset.ready;$('delete-count').classList.remove('tick');
  updateUI();
  scheduleFitCue();
  playtest.record('level_start',{campaignRevision:CAMPAIGN_VERSION,level:state.level.number,attempt:attemptId,custom:!!state.level.custom,difficulty:state.level.difficulty,initialChoices:state.available().length});
  if(!state.level.custom){platform.adapter.levelStart(state.level.number);platform.analytics.trackProgression('Start',state.level.number);}
  $('board-message').classList.remove('visible');clearTimeout(messageTimer);
  if(!stayHome&&number===2)message('At a crossing, pull the zipper on top first.',4500);
  if(!stayHome&&number===3)message('Pulling one zipper can uncover the next in a chain.',4500);
  if(!stayHome&&number===4)message('Follow each zipper. It can have more than one blocker.',4500);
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

function recordMove(id,beforeChoices,blocked){
  syncBoardProgress();
  moveCount++;
  const afterChoices=state.available().length;
  playtest.record(blocked?'wrong_move':'zipper_cleared',{attempt:attemptId,level:state.level.number,zipper:id,beforeChoices,afterChoices,unlocked:blocked?0:afterChoices-beforeChoices+1,elapsedMs:Math.round(performance.now()-attemptStartedAt)});
}

async function attempt(id) {
  if(adBusy||foulInFlight||modal.open||playLayout.classList.contains('home-mode')||!state||state.won||state.lost||inFlight.has(id))return;
  const attemptedState=state;
  const hadFocus=document.activeElement?.closest?.('.zipper-piece')?.dataset.id===String(id);
  const beforeChoices=state.available().length;
  const deleted=deleteArmed;
  if(deleted&&isBusy())return;
  const blocker=deleted?null:state.blocker(id);
  if(blocker!==null) {
    if(!state.remaining.some(piece=>piece.id===id))return;
    foulInFlight=true;
    inFlight.add(id);
    wakeAudio();
    updateUI();
    await renderer.blocked(id,blocker,reducedMotion(),()=>{
      state.attempt(id);
      recordMove(id,beforeChoices,true);
      updateUI();sound('blocked');haptic([18,25,24]);
      $('hearts').children[state.hearts]?.classList.add('heart-lost');
      message('This zipper is underneath. Pull the highlighted one first.');
    });
    foulInFlight=false;
    inFlight.delete(id);
    updateUI();
    if(state.lost){outcomeLogged=true;playtest.record('level_fail',{attempt:attemptId,level:state.level.number,moves:moveCount,hints:hintsUsed,elapsedMs:Math.round(performance.now()-attemptStartedAt)});if(!state.level.custom){platform.adapter.levelFail(state.level.number);platform.analytics.trackProgression('Fail',state.level.number);}showLost();}
    return;
  }
  const result=deleted?state.deleteZipper(id):state.attempt(id);
  if(result.type!=='escaped')return;
  if(deleted){
    setDeleteMode(false);
    playtest.record('delete_used',{attempt:attemptId,level:state.level.number,zipper:id});
  }
  if(state.won)finishing=true;
  inFlight.add(id);
  recordMove(id,beforeChoices,false);
  updateUI();
  wakeAudio();
  const escapePromise=renderer.escape(result.arrow,reducedMotion(),()=>{sound('zip-release');haptic(8);},deleted);
  escapePromises.set(id,escapePromise);
  await escapePromise;
  escapePromises.delete(id);
  inFlight.delete(id);
  if(hadFocus){
    const next=state.available()[0];
    if(next)renderer.groups.get(next.id)?.focus({preventScroll:true});
  }
  if(state.won){
    if(escapePromises.size>0)await Promise.all(escapePromises.values());
    if(state===attemptedState&&!outcomeLogged){
      outcomeLogged=true;
      if(!state.level.custom){progress.completed[state.level.number]=Math.max(progress.completed[state.level.number]??0,state.hearts);creditHintOnLevelComplete(progress,3);persist();ads.noteWin(state.level.number);platform.adapter.levelComplete(state.level.number);platform.analytics.trackProgression('Complete',state.level.number,{score:state.hearts});playServices.onLevelWin({level:state.level.number,score:state.hearts,completedCount:Object.keys(progress.completed).length,reviewKey:'bluhook-unzip-it-review-v1'});}
      if (!state.level.custom) rewardedSkip.clear(state.level.number);
      playtest.record('level_complete',{campaignRevision:CAMPAIGN_VERSION,attempt:attemptId,level:state.level.number,custom:!!state.level.custom,moves:moveCount,mistakes:state.mistakes,hints:hintsUsed,elapsedMs:Math.round(performance.now()-attemptStartedAt)});
      sound('win');await renderer.complete(reducedMotion());
      // Let the final touch's click finish before revealing buttons under it.
      if(reducedMotion())await new Promise(resolve=>setTimeout(resolve,120));
      if(state!==attemptedState)return;
      finishing=false;
      updateUI();showWon();
    }
  } else {
    updateUI();
  }
}

function showModal(html,{wide=false,closable=true,dismissible=closable}={}){
  renderer.cancelPull();
  setDeleteMode(false);
  stopReviveCountdown();
  stopFitCue(false);
  ads.hideBanner();
  modalDismissible=dismissible;
  modal.classList.toggle('modal-wide',wide);
  $('modal-close').hidden=!closable;
  $('modal-content').innerHTML=html;
  if(!modal.open)modal.showModal();
  const card=modal.querySelector('.modal-card');
  if(card)card.scrollTop=0;
}

function closeModal(){
  stopReviveCountdown();
  ads.hideBanner();
  if(modal.open)modal.close();
  scheduleFitCue();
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
  if(finishing||foulInFlight)return;
  setDeleteMode(false);
  renderer.cancelPull();
  clearTimeout(homeHideTimer);homeHideTimer=null;
  stopFitCue(false);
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
  if(animate&&wasHome&&state.level.number===1&&!state.cleared)message('Tap to unzip, or drag the tab both ways.',5000);
  scheduleFitCue();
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
      <li><span>1</span><div><b>Find a zipper on top</b><small>At a crossing, the ribbon that runs over the others must come off first.</small></div></li>
      <li><span>2</span><div><b>Tap or pull</b><small>Tap to pull automatically, or drag the tab back and forth. Hitting a zipper at a crossing costs 1 heart and closes your zipper again.</small></div></li>
      <li><span>3</span><div><b>Pan, zoom &amp; use tools</b><small>Fit shows the whole board. Hint outlines a zipper you can pull. Select Delete, then choose any zipper to remove.</small></div></li>
    </ol>
    <button class="modal-primary" id="got-it">${icon('arrow')}<span>Let's Play</span></button>
    <p class="modal-copy-footnote">Keyboard: Tab + Enter · H Hint · D Delete · 0 Fit</p>
  `,{closable:true,dismissible:true});
  $('got-it').onclick=closeModal;
}

function showLevels(page, focusPage = false) {
  const unlocked = unlockedLevel();
  const current = state.level.custom ? unlocked : state.level.number;
  showModal(renderCampaignPicker({page, total: CAMPAIGN_SIZE, unlocked, current, banner: true, level(number) {
    const config = levelConfig(number);
    const score = progress.completed[number];
    return {difficulty: config.difficulty, completed: Boolean(score),
      detail: score ? ', completed with ' + score + ' hearts' : '', result: (score ? '<span class="tile-hearts" aria-hidden="true">' + heartsMarkup(score) + '</span>' : '')};
  }}), {wide: true, closable: true, dismissible: true});
  bindCampaignPicker($('modal-content'), number => { hideHome();closeModal();startLevel(number); }, target => showLevels(target, true), focusPage);
  attachBanner('levels');
}

function showSettings(){
  const onHome = Boolean(document.getElementById('home-screen').closest('.home-mode'));
  if (onHome) {
    showModal(`
      <h2 id="modal-title" class="modal-heading">SETTINGS</h2>
      <div class="settings-toggles">
        <div class="setting-row">
          <span class="setting-label">${settingsControlIcon('sound')}<span>Sound</span></span>
          <button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button>
        </div>
      </div>
      <div class="modal-stack">
        <button class="modal-btn" id="settings-how">${icon('help')}<span>How to Play</span></button>
      </div>
    `,{closable:true,dismissible:true});
    addGameThemeSetting($('modal-content').querySelector('.settings-toggles'));
    $('setting-sound').onclick=()=>{
      progress.sound=!progress.sound;persist();
      $('setting-sound').setAttribute('aria-checked',String(progress.sound));
      updateUI();
      if(progress.sound)sound('ui-toggle-on');
      haptic(6,'subtle');
    };
    $('settings-how').onclick=showHow;
    return;
  }
  const canVib=gameHapticsSupported();
  showModal(`
    <h2 id="modal-title" class="modal-heading">SETTINGS</h2>
    <div class="settings-toggles">
      <div class="setting-row">
        <span class="setting-label">${settingsControlIcon('sound')}<span>Sound</span></span>
        <button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button>
      </div>
      <div class="setting-row" ${canVib?'':'hidden'}>
        <span class="setting-label">${settingsControlIcon('vibration')}<span>Vibration</span></span>
        <button id="setting-vibration" class="switch" role="switch" aria-label="Vibration" aria-checked="${progress.vibration}"></button>
      </div>
    </div>
    <div class="modal-stack">
      <button class="modal-btn" id="settings-levels">${icon('grid','grid-icon')}<span>Levels</span></button>
      <button class="modal-btn" id="settings-restart">${icon('restart')}<span>Restart</span></button>
      <button class="modal-btn" id="settings-home">${icon('home')}<span>Home</span></button>
      <button class="modal-btn" id="settings-how">${icon('help')}<span>How to Play</span></button>
    </div>
  `,{closable:true,dismissible:true});
  addGameThemeSetting($('modal-content').querySelector('.settings-toggles'));
  addGamePlayServiceSettings($('modal-content').querySelector('.modal-stack'),platform,{onStatus:msg=>{closeModal();message(msg);}});
  for(const [id,name] of [['sound','sound'],['vibration','vibration']]){
    $(`setting-${id}`).onclick=()=>{
      progress[name]=!progress[name];persist();
      $(`setting-${id}`).setAttribute('aria-checked',String(progress[name]));
      updateUI();
      if(name==='sound'&&progress.sound)sound('ui-toggle-on');
      if(name==='vibration'&&progress.vibration)haptic(10,'subtle');
      else if(name==='sound')haptic(6,'subtle');
    };
  }
  $('settings-levels').disabled=isBusy();
  $('settings-levels').onclick=()=>showLevels();
  $('settings-restart').onclick=()=>{closeModal();showRestart();};
  $('settings-home').onclick=showHome;
  $('settings-how').onclick=showHow;
}

function showRestart(){
  if(isBusy())return;
  if(state.cleared===0&&state.mistakes===0&&!state.pulls.size){message('A fresh start. Find a zipper on top.');return;}
  showModal(`
    <h2 id="modal-title" class="modal-heading">RESTART?</h2>
    <p class="modal-caption">Reset Level ${state.level.custom?'TEST':String(state.level.number).padStart(2,'0')} with all zippers, hearts, hints, and deletes restored.</p>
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
  rewardedSkip.attach($('modal-content').querySelector('.modal-stack'), adContext());
}

function showLost(){
  rewardedSkip.fail(adContext());
  if (rewardedSkip.available(adContext())) { showGameOver(); return; }
  if(ads.rewardAllowed('revive',adContext()))showOutOfLives();
  else showGameOver();
}

function hint(){
  if(isBusy()||modal.open)return;
  setDeleteMode(false);
  const prevHints=state.hints;
  const arrow=state.hint();
  if(!arrow){
    if(!state.hints&&ads.rewardAllowed('hint',adContext())){showHintReward();return;}
    message('All hints used. Look for a zipper on top.');return;
  }
  const deducted=state.hints<prevHints;
  if(deducted){
    syncBoardProgress();
    hintsUsed++;playtest.record('hint_used',{attempt:attemptId,level:state.level.number});
  }
  sound('tap');haptic(8,'subtle');renderer.highlight(arrow.id);updateUI();
}

function showHintReward(tool='hint'){
  const isDelete=tool==='delete',label=isDelete?'Deletes':'Hints';
  showModal(`
    <div class="modal-center">
      <h2 id="modal-title" class="modal-heading">NEED ${label.toUpperCase()}?</h2>
      <p class="modal-caption">Watch a short ad for 3 ${label.toLowerCase()}.</p>
      <div class="modal-stack">
        <button class="modal-primary" id="reward-${tool}">${icon('video','modal-video-icon')}<span>Get +3 ${label}</span></button>
      </div>
      <button class="modal-text-btn" id="skip-hint-ad">No Thanks</button>
    </div>
  `,{closable:false,dismissible:true});
  $('skip-hint-ad').onclick=closeModal;
  $(`reward-${tool}`).onclick=async()=>{
    const current=state;closeModal();
    let free=[];
    const result=await ads.reward(tool,adContext(),()=>{
      if(state===current&&!state.won&&!state.lost){
        if(isDelete)state.deletes+=3;
        else{
          free=state.available().slice(0,3);
          const granted=Math.min(3,Math.max(0,state.hints)+3);
          state.hints=free.length?Math.max(0,granted-1):granted;
        }
        syncBoardProgress();
      }
    });
    updateUI();
    if(result.rewarded&&state===current&&!state.won&&!state.lost){
      if(isDelete){setDeleteMode(true);return;}
      if(free.length){
        state.lastHintId=free[0].id;
        renderer.highlightMany(free.map(a=>a.id));
        sound('tap');haptic(10,'light');
      }
    }else if(!result.rewarded){
      message('No reward earned. You can keep playing.');
    }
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
  haptic(6,'subtle');
  if(progress.sound)sound('ui-toggle-on');
}

function toggleVibration(){
  if(adBusy)return;
  progress.vibration=!progress.vibration;
  persist();
  updateVibrateButton();
  sound(progress.vibration?'ui-toggle-on':'ui-toggle-off');
  if(progress.vibration)haptic(10,'subtle');
}

function setDeleteMode(active){
  if(deleteArmed&&!active){
    clearTimeout(messageTimer);
    $('board-message').classList.remove('visible');
  }
  deleteArmed=active;
  $('board').classList.toggle('deleting',active);
  $('delete-button').setAttribute('aria-pressed',String(active));
  if(active)message('Choose a zipper to delete.');
}

function toggleDelete(){
  if(isBusy()||modal.open||state.won||state.lost)return;
  if(!state.deletes){
    if(ads.rewardAllowed('delete',adContext()))showHintReward('delete');
    return;
  }
  renderer.cancelPull();
  setDeleteMode(!deleteArmed);
  uiFeedback();
}

renderer.bindPulls({
  canPull:()=>!!state&&!deleteArmed&&!isBusy()&&!modal.open&&!renderer.inputLocked&&!state.won&&!state.lost,
  onAttempt:attempt,
  onPickup:()=>{sound('ui');haptic(5,'subtle');},
  onSlide:teeth=>sound('zip-slide',teeth),
  onDrop:syncBoardProgress,
  reduced:reducedMotion
});
$('sound-button').onclick=toggleSound;
$('home-sound-button').onclick=toggleSound;
$('home-vibrate-button').onclick=toggleVibration;
$('home-play').onclick=()=>hideHome(true);
$('home-levels').onclick=()=>showLevels();
$('delete-button').onclick=toggleDelete;
$('hint-button').onclick=hint;
$('settings-button').onclick=()=>{if(!adBusy&&!foulInFlight)showSettings();};
$('home-settings').onclick = showSettings;
$('level-title').onclick=()=>{if(!isBusy())showLevels();};
$('fit-button').onclick=()=>{if(adBusy)return;uiFeedback('ui');stopFitCue(true);renderer.fit();};
$('modal-close').onclick=closeModal;
$('board-finish-action').onclick=()=>state.won?nextPuzzle():startLevel(state.level.number,state.level.custom?state.level:null);
document.addEventListener('click',e=>{
  const btn=e.target?.closest?.('button');
  if(!btn||btn.disabled||adBusy)return;
  const skip=new Set(['sound-button','home-sound-button','home-vibrate-button','setting-sound','setting-vibration','delete-button','hint-button','fit-button']);
  if(skip.has(btn.id))return;
  const backIds=new Set(['modal-close','keep-playing','skip-hint-ad','revive-skip','win-home','lost-home','settings-home']);
  uiFeedback(backIds.has(btn.id)?'ui-back':'ui');
},true);
modal.addEventListener('close',stopReviveCountdown);
modal.addEventListener('click',e=>{if(e.target===modal&&modalDismissible){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
document.addEventListener('keydown',e=>{
  if(adBusy||modal.open||playLayout.classList.contains('home-mode')||e.ctrlKey||e.metaKey||e.altKey||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
  if(e.key.toLowerCase()==='h'){e.preventDefault();hint();}
  if(e.key.toLowerCase()==='d'){e.preventDefault();toggleDelete();}
  if(e.key==='Escape'&&deleteArmed){e.preventDefault();setDeleteMode(false);}
  if(e.key.toLowerCase()==='m'){e.preventDefault();toggleSound();}
});
function runTbhSplash(){
  const splash=$('tbh-splash');
  if(!splash)return;
  if(reducedMotion()||customId){splash.hidden=true;return;}
  setTimeout(()=>{
    splash.classList.add('dissolving');
    setTimeout(()=>{splash.hidden=true;splash.classList.remove('dissolving');},660);
  },820);
}
const customId=new URLSearchParams(location.search).get('custom');
if(customId){try{startLevel(0,loadPlayableCustom(customId));}catch(error){startLevel(progress.level,null,{stayHome:true});showHome();message(error.message,4000);}}
else{startLevel(progress.level,null,{stayHome:true,restore:progress.board?.level===progress.level?progress.board:null});showHome();}
runTbhSplash();
platform.start();

initGameShell();
