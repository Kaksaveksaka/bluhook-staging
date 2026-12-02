const PLAYTEST_KEY='arrow-escape-playtest-v1';
export class PlaytestLog{
  constructor(storage){try{this.storage=storage??globalThis.localStorage;this.events=JSON.parse(this.storage.getItem(PLAYTEST_KEY))??[];}catch{this.events=[];}
    if(!Array.isArray(this.events))this.events=[];this.events=this.events.slice(-3000);
  }
  record(type,detail={}){
    const event={type,time:Date.now(),...detail};this.events.push(event);this.events=this.events.slice(-3000);
    try{this.storage?.setItem(PLAYTEST_KEY,JSON.stringify(this.events));}catch{}
    return event;
  }
  export(){return {schemaVersion:1,scope:'local playtest observations; not population estimates',events:this.events};}
}
