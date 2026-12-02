// The publisher supplies an SDK bridge. There are no fake ads, publisher IDs,
// or automatic tracking scripts in this build. Consent is denied by default.
export const AD_POLICY=Object.freeze({firstAdLevel:8,sessionGraceMs:120000,interstitialGapMs:120000,rewardQuietMs:120000,winsBetweenInterstitials:3,maxInterstitialsPerSession:3,rewardCooldownMs:30000,maxHintRewards:2,maxRevives:1,timeoutMs:120000});
export class AdsController{
  constructor({provider=null,now=()=>Date.now(),onPause=()=>{},onResume=()=>{},onEvent=()=>{},policy={}}={}){
    this.provider=provider;this.now=now;this.onPause=onPause;this.onResume=onResume;this.onEvent=onEvent;this.policy={...AD_POLICY,...policy};
    this.startedAt=now();this.lastInterstitial=-Infinity;this.lastReward=-Infinity;this.interstitials=0;this.wins=0;this.seenWins=new Set();this.rewards=new Map();this.busy=false;this.banner=null;
  }
  consent(){try{return this.provider?.canRequestAds?.()===true;}catch{return false;}}
  ready(format,placement){try{return this.consent()&&this.provider?.isReady?.(format,placement)===true;}catch{return false;}}
  noteWin(level){if(!this.seenWins.has(level)){this.seenWins.add(level);this.wins++;}}
  rewardAllowed(placement,context){
    if(!['hint','revive'].includes(placement)||this.busy||context.custom||context.level<this.policy.firstAdLevel||context.visible===false)return false;
    const used=this.rewards.get(`${context.attempt}:${placement}`)??0,cap=placement==='hint'?this.policy.maxHintRewards:this.policy.maxRevives;
    return used<cap&&this.now()-this.lastReward>=this.policy.rewardCooldownMs&&this.ready('rewarded',placement);
  }
  interstitialAllowed(context){
    return !this.busy&&!context.custom&&context.visible!==false&&context.transition==='level_complete'&&context.level>=this.policy.firstAdLevel&&
      this.now()-this.startedAt>=this.policy.sessionGraceMs&&this.now()-this.lastInterstitial>=this.policy.interstitialGapMs&&this.now()-this.lastReward>=this.policy.rewardQuietMs&&
      this.wins>=this.policy.winsBetweenInterstitials&&this.interstitials<this.policy.maxInterstitialsPerSession&&this.ready('interstitial','level_complete');
  }
  async show(format,placement){
    if(this.busy)return {shown:false,rewarded:false};this.busy=true;this.hideBanner();
    let earned=false,shown=false;
    try{
      this.onPause();
      return await new Promise(resolve=>{
        let done=false;
        const finish=error=>{if(done)return;done=true;clearTimeout(timer);resolve({shown,rewarded:format==='rewarded'&&earned,error});};
        const timer=setTimeout(()=>finish('timeout'),this.policy.timeoutMs);
        try{
          const result=this.provider[format==='rewarded'?'showRewarded':'showInterstitial']({placement,
            onStart:()=>{if(done)return;shown=true;this.onEvent('ad_impression',{format,placement});},
            onReward:()=>{if(!done&&format==='rewarded')earned=true;},
            onClose:()=>finish(null),onError:()=>finish('sdk_error')});
          if(result===false)finish('no_fill');else result?.catch?.(()=>finish('sdk_error'));
        }catch{finish('sdk_error');}
      });
    }finally{this.busy=false;this.onResume();}
  }
  async reward(placement,context,grant){
    if(!this.rewardAllowed(placement,context))return {shown:false,rewarded:false};
    const result=await this.show('rewarded',placement);
    if(result.shown||result.rewarded)this.lastReward=this.now();
    if(result.rewarded){
      const key=`${context.attempt}:${placement}`;this.rewards.set(key,(this.rewards.get(key)??0)+1);
      grant();this.onEvent('reward_granted',{placement,level:context.level});
    }
    return result;
  }
  async betweenLevels(context){
    if(!this.interstitialAllowed(context))return {shown:false};
    const result=await this.show('interstitial','level_complete');
    if(result.shown){this.lastInterstitial=this.now();this.interstitials++;this.wins=0;}
    return result;
  }
  mountBanner(container,context){
    this.hideBanner();
    if(!container||this.busy||context.custom||context.level<this.policy.firstAdLevel||!['levels','results'].includes(context.screen)||!this.ready('banner',context.screen))return false;
    try{this.banner=this.provider.mountBanner?.({container,placement:context.screen})??null;return !!this.banner;}catch{return false;}
  }
  hideBanner(){try{this.banner?.destroy?.();}catch{}this.banner=null;}
}
