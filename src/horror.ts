export type Sighting={x:number;z:number;pose:number;observed:boolean;active:boolean;distance:number};
export type HorrorInput={angels:readonly Sighting[];running:boolean;powered:boolean;lightOn:boolean};
export type HorrorEvent='realization'|'warning'|'dark';
export type BlackoutPhase='quiet'|'warning'|'snuffing'|'dark';
export type EncounterProgress={elapsed:number;powered:boolean;hasKey:boolean;playerZ:number;blackoutStarted:boolean};
export const OPENING_TIMING={angelWake:2.5,warningAt:7,snuffAt:8,darkAt:10,flashlightGrace:1.3} as const;
/**
 * Story mode: the opening waits for Chapter I to call beginTenebrae() after
 * the sanctuary lamp dies. The candles then go out from the altar toward the
 * door over six seconds, so the dark visibly walks down the nave.
 */
export const STORY_TENEBRAE={warningAt:0,snuffAt:1.2,darkAt:7.4,flashlightGrace:2.4} as const;
export type OpeningTiming={warningAt:number;snuffAt:number;darkAt:number;flashlightGrace:number};

/** Awakening is encounter progress, not a requirement to keep electricity on. */
export function shouldAwakenAngel(index:number,seen:boolean,progress:EncounterProgress){
  if(index===0)return (seen&&progress.elapsed>=OPENING_TIMING.angelWake)||progress.blackoutStarted||progress.powered||progress.hasKey;
  return index===1&&(progress.blackoutStarted||progress.hasKey||(progress.powered&&progress.playerZ>0));
}
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{x=clamp(x);return x*x*(3-2*x);};

/** Shared by the flame shader, candle lights and their spatial extinguish cues. */
export function candleStrength(z:number,progress:number){
  const threshold=.08+clamp((z+14)/26)*.68;
  return 1-smooth((progress-threshold)/.16);
}
/**
 * Reverse Tenebrae (Chapter IV): as progress goes from 0 to 1 the candles
 * relight in the order they died, from the altar toward the door.
 */
export function relightStrength(z:number,progress:number){
  const threshold=.08+clamp((z+14)/26)*.68;
  return smooth((progress-threshold)/.16);
}

/** Player knowledge and encounter pacing, independent of rendering/audio clocks. */
export class HorrorDirector {
  aware=false;fear=0;phase:BlackoutPhase='quiet';
  /** Opening timing in use: the fixed default, or the story's Tenebrae. */
  timing:OpeningTiming=OPENING_TIMING;
  private held=false;private openingClock=0;
  private sightings=new Map<number,{x:number;z:number;pose:number}>();
  private memory=0;private elapsed=0;
  reset(checkpoint=false){
    this.aware=checkpoint;this.fear=checkpoint?.25:0;this.phase=checkpoint?'dark':'quiet';
    this.elapsed=0;this.memory=0;this.sightings.clear();
    this.timing=OPENING_TIMING;this.held=false;this.openingClock=0;
  }
  get blackout(){return this.phase==='dark'?1:this.phase==='snuffing'?clamp((this.openingClock-this.timing.snuffAt)/(this.timing.darkAt-this.timing.snuffAt)):0;}
  /** Freeze the opening until the story starts it (fresh, unlit runs only). */
  holdOpening(){if(this.phase==='quiet'){this.held=true;this.openingClock=0;}}
  /** Begin the candle blackout now, with the story's timing. */
  beginTenebrae(timing:OpeningTiming=STORY_TENEBRAE){if(this.phase!=='quiet')return;this.held=false;this.timing=timing;this.openingClock=0;}
  get openingHeld(){return this.held;}
  get bpm(){return this.aware?Math.round(58+this.fear*78):0;}
  update(dt:number,input:HorrorInput):HorrorEvent[]{
    const events:HorrorEvent[]=[];
    this.elapsed+=dt;if(!this.held)this.openingClock+=dt;
    let seenThreat=0;
    input.angels.forEach((angel,index)=>{
      if(!angel.observed)return;
      const previous=this.sightings.get(index);
      if(previous&&(Math.hypot(angel.x-previous.x,angel.z-previous.z)>.28||angel.pose!==previous.pose)){
        if(!this.aware){this.aware=true;events.push('realization');this.fear=Math.max(this.fear,.34);}
        this.memory=Math.max(this.memory,clamp(1-angel.distance/16));
      }
      this.sightings.set(index,{x:angel.x,z:angel.z,pose:angel.pose});
      if(angel.active)seenThreat=Math.max(seenThreat,clamp(1-angel.distance/12));
    });
    if(this.aware){
      // Memory persists after looking away; hidden enemies are not a proximity radar.
      this.memory=Math.max(seenThreat,this.memory-dt*.045);
      const darkness=this.blackout*(input.lightOn?.08:.23);
      const target=clamp(.12+this.memory*.7+darkness+(input.running?.1:0)-(input.powered?.04:0));
      this.fear+=(target-this.fear)*(1-Math.exp(-dt/(target>this.fear?.65:7)));
    }
    // Count active gameplay, independently of route or recognition. Absolute
    // boundaries keep the opening on time without accumulating phase drift.
    if(this.phase==='quiet'&&!this.held&&this.openingClock>=this.timing.warningAt){this.phase='warning';events.push('warning');}
    if(this.phase==='warning'&&this.openingClock>=this.timing.snuffAt)this.phase='snuffing';
    if(this.phase==='snuffing'&&this.openingClock>=this.timing.darkAt){this.phase='dark';events.push('dark');}
    return events;
  }
}
