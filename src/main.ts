import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeWorld,canStand,sightBlockers,type Station } from './world';
import { loadAngels,type Angel } from './angels';
import { Soundscape } from './audio';
import { HorrorDirector,candleStrength,relightStrength,shouldAwakenAngel,OPENING_TIMING } from './horror';
import { createFlashlight } from './flashlight';
import type { ObservationLighting,SightLight } from './illumination';
import { startMenuDread } from './menu-dread';
import { FinishShader,damp } from './cinematic';
import { loadTuning,applyTuning,applyArtTuning } from './tuning';
import { loadCherubs,type Cherubs } from './cherubs';
import { loadHands,type Hands } from './hands';
import { makeVigil,type Vigil } from './vigil';
import { isObserved } from './visibility';
import { Story,NOTE_TEXT,SEPULCHRE_STAND,type StoryUi } from './story';
import { BOOK,SIGNED } from './watchbook';
import { floorAt,placeName } from './levels';
import { makeLightPool,type LightPool } from './lightpool';
import { addLod,updateLods,lodReady,lodStats } from './lod';
import { playPrologue, prologueSeen } from './prologue';
import { MenuAmbience } from './menu-ambience';
import { makeGuide,guideStation,type Guide } from './guide';
import { makeWayfinding,wayStation,RECALL_MAX,RECALL_REST,type Wayfinding } from './wayfinding';
const MENU_FOV=56,PLAY_FOV=64;const menuCam={x:0,y:0};
startMenuDread();
// The title's own sound, silent while the story is told or the game is played.
const menuSound=new MenuAmbience();let onTitle=true,telling=false;
const updateMenuSound=()=>menuSound.setActive(onTitle&&!telling);
function tellStory(muted:boolean,fromGesture:boolean){telling=true;updateMenuSound();void playPrologue({muted,fromGesture}).finally(()=>{telling=false;updateMenuSound();});}
updateMenuSound();
// The story behind the game, told once on the very first visit; THE STORY on the title replays it.
if (!prologueSeen()) tellStory(false, false); else document.documentElement.classList.add('prologue-seen');

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const show=(id:string,v:boolean)=>$(id).classList.toggle('hidden',!v);
const canvas=$<HTMLCanvasElement>('world');canvas.classList.add('loading');
const scene=new THREE.Scene();scene.background=new THREE.Color(0x0d161b);scene.fog=new THREE.FogExp2(0x111b20,.027);
const camera=new THREE.PerspectiveCamera(64,innerWidth/innerHeight,.06,140);camera.rotation.order='YXZ';
scene.add(camera);const torch=createFlashlight(camera);
camera.userData.reflectionEnabled=true;
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.35));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;/* PCFSoft doubles the shader programs and, through Direct3D, freezes the first frame for tens of seconds */renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.info.autoReset=false;
const pmrem=new THREE.PMREMGenerator(renderer),envScene=new RoomEnvironment();scene.environment=pmrem.fromScene(envScene,.04).texture;scene.environmentIntensity=.075;envScene.dispose();pmrem.dispose();
// HalfFloat keeps HDR values for bloom; MSAA restores the edge quality the
// composer otherwise loses (canvas antialiasing does not apply to its targets).
// 2x MSAA: on integrated GPUs a 4x half-float target costs more than all the lighting.
// No MSAA: on the half-float buffer it cost a third of the frame on integrated GPUs.
// Edges are smoothed after tone mapping instead (below), for a fraction of the cost.
const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:0}));composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.25,.55,.95);composer.addPass(bloom);
// Bloom is a blur: build it from a half-resolution image.
{const setBloomSize=bloom.setSize.bind(bloom);bloom.setSize=(w:number,h:number)=>setBloomSize(Math.max(1,w>>1),Math.max(1,h>>1));bloom.setSize(innerWidth,innerHeight);}
// Tone mapping, FXAA and the film finish are one pass (FinishShader): no MSAA (nine
// milliseconds on integrated GPUs), no separate output and antialiasing passes.
const film=new ShaderPass(FinishShader);composer.addPass(film);film.uniforms.texel.value.set(1/(innerWidth*renderer.getPixelRatio()),1/(innerHeight*renderer.getPixelRatio()));
const flashlightPower=32;
const flashlight=new THREE.SpotLight(0xffedd1,flashlightPower,26,Math.PI/7,.75,1.7);flashlight.castShadow=true;flashlight.shadow.mapSize.set(1024,1024);flashlight.shadow.bias=-.0002;flashlight.shadow.normalBias=.015;scene.add(flashlight,flashlight.target);
flashlight.shadow.autoUpdate=false;
const fill=new THREE.PointLight(0xafc2c9,.7,4,2);scene.add(fill);
const sound=new Soundscape(),horror=new HorrorDirector();
const snuffed=new Set<number>();let torchDrawn=false,walking=false;
let world:Awaited<ReturnType<typeof makeWorld>>|undefined,angels:Angel[]=[],cherubs:Cherubs|undefined,story:Story|undefined,guide:Guide|undefined,way:Wayfinding|undefined,ready=false;
/** Remembering the way (hold Q): the lids are shut on purpose. */
let recalling=false,recallTime=0,recallRest=0;
type Mode='menu'|'playing'|'paused'|'caught'|'dead'|'won'|'cinematic';let mode:Mode='menu';let caughtTime=0;
let powered=false,hasKey=false,hasOil=false,hasLampKey=false,readNote=false,stage=0,elapsed=0,blinkCount=0,eye=1,blinkTime=0,blinkCooldown=0,autoBlink=true,lightOn=true,quality=true;
/** AUTO trades pixels for frame rate; HIGH always draws at full resolution; PERFORMANCE drops the extras. Saved between visits. */
type QualityMode='auto'|'high'|'performance';let qualityMode:QualityMode='auto';
// useTapped: E (or a click) went down since the last interaction frame. TAP_SECONDS: the
// longest action a tap completes on its own; anything longer is a deliberate hold.
let useTapped=false;const TAP_SECONDS=.6;
let yaw=0,pitch=0,sensitivity=1,stepTime=0,walkTime=0,hold=0,station:Station|null=null,subtitleTimer=0,grace=4,secondIntro=false;
const START_Z=14.35;
// Scratch vectors for per-frame work: reused so the frame loop allocates nothing.
const scratchDelta=new THREE.Vector3(),scratchHand=new THREE.Vector3();
const player=new THREE.Vector3(0,1.68,START_Z),keys=new Set<string>(),forward=new THREE.Vector3(),right=new THREE.Vector3(),direction=new THREE.Vector3();
let lastTime=performance.now(),frameMs=16,menuMouse={x:0,y:0},noticeTimeout=0;
// chapter4: 1 = the Book has been read, 2 = the Sepulchre light is in hand (after the Strepitus).
const checkpoint={powered:false,hasKey:false,hasOil:false,chapter4:0};
const clearCheckpoint=()=>{checkpoint.powered=checkpoint.hasKey=checkpoint.hasOil=false;checkpoint.chapter4=0;};
// Chapter IV: the Sepulchre light. Statues within this distance of it can be seen;
// while it is carried the Carved move slowly, so the windlass stays fair.
const LANTERN_SIGHT=7,LANTERN_PACE=.9;
const relit=new Set<number>();
const objectives=['Restore the power in the sacristy.','Find the key in the archive.','Return to the entrance. Unlock the gate.'];
// Story UI: chapter title cards, the HUD chapter mark, and the note in his hand.
let cardTimeout=0;
const ui:StoryUi={
  card(numeral,title,line,seconds=5.2){
    $('chapter-numeral').textContent=numeral;$('chapter-title').textContent=title;$('chapter-line').textContent=line;
    const card=$('chapter-card');card.classList.remove('show');void card.offsetWidth;card.classList.add('show');
    clearTimeout(cardTimeout);cardTimeout=window.setTimeout(()=>card.classList.remove('show'),seconds*1000);
  },
  objective(text){$('objective').textContent=text;showObjective(8);},
  subtitle:(text,seconds=5)=>subtitle(text,seconds),
  note(open){
    const view=$('note-view');
    if(open){
      $('note-ink').innerHTML=NOTE_TEXT.map((line,i)=>`<p class="${i===NOTE_TEXT.length-2?'last':i===NOTE_TEXT.length-1?'sign':''}">${line}</p>`).join('');
      view.classList.remove('hidden');void view.offsetWidth;view.classList.add('open');
    }else{view.classList.remove('open');window.setTimeout(()=>{if(!view.classList.contains('open'))view.classList.add('hidden');},400);}
  },
  chapterMark(numeral,title){$('chapter-mark').innerHTML=`${numeral} <span>${title}</span>`;},
  page(lines,hint=''){
    const view=$('note-view'),hintEl=view.querySelector('.note-hint')!;
    if(lines){
      $('note-ink').innerHTML=lines.map((line,i)=>`<p class="${i===lines.length-1?'sign':''}">${line}</p>`).join('');
      hintEl.innerHTML=`<kbd>E</kbd> ${hint}`;view.classList.add('vellum');
      view.classList.remove('hidden');void view.offsetWidth;view.classList.add('open');
    }else{view.classList.remove('open');window.setTimeout(()=>{if(!view.classList.contains('open')){view.classList.add('hidden');view.classList.remove('vellum');hintEl.innerHTML='<kbd>E</kbd> PUT THE NOTE DOWN';}},400);}
  },
  book(open,spread){
    const view=$('book-view');
    if(!open){view.classList.remove('open');window.setTimeout(()=>{if(!view.classList.contains('open'))view.classList.add('hidden');},400);return;}
    const page=BOOK[spread];$('book-left').innerHTML=page.left;$('book-right').innerHTML=page.right;
    $('book-count').textContent=`${spread+1} / ${BOOK.length}`;$('book-next').textContent=spread===BOOK.length-1?'CLOSE THE BOOK':'TURN THE PAGE';
    view.classList.remove('hidden');void view.offsetWidth;view.classList.add('open');
  },
};
// Chapter V: Lauds. Kneeling at the rail where Ambrose knelt: movement locks, the
// eyes can still turn. Standing up before first light breaks Rule VI.
let kneelTime=-1,standHold=0,flinching=false,hands:Hands|null=null,vigil:Vigil|null=null,sequence='',sequenceTime=0;
const kneelFrom=new THREE.Vector3(),KNEEL_EYE=new THREE.Vector3(1.7,1.08,-11.02);
// Ambrose beside Ellis, and the Book on the rail, appear only where nobody is looking.
const AMBROSE_BESIDE=new THREE.Box3(new THREE.Vector3(-.05,0,-11.75),new THREE.Vector3(.85,1.35,-10.95)),RAIL_BOOK=new THREE.Box3(new THREE.Vector3(.8,.95,-12),new THREE.Vector3(1.45,1.12,-11.5));
let deathNote:{title:string;copy:string}|null=null,deaths=0;
/** Point lights drawn at once (src/lightpool.ts). */
/** Layer the floor reflection draws (plus every light). */
const REFLECTED_LAYER=1,REFLECTED=/^(angel|cherub|ambrose|sanctuary\.(veiled|redGlass|gilt)|world\.(window|stainedGlass|wax|bulb))/;
/** Beyond this many metres a heavy scan draws its simplified triangles. */
const LOD_DISTANCE=7;
/** Unshadowed spotlights (moon shafts, the angel rim) drawn at once. */
const SPOT_LIGHT_BUDGET=2;
const POINT_LIGHT_BUDGET=6;let lightPool:LightPool|null=null;
// Adaptive resolution: hold the frame rate by trading pixels (never shaders, so nothing
// recompiles). Step down after a sustained slow stretch, climb back only with clear
// headroom, and wait between changes: each one reallocates the render targets.
let resScale=1,frameEma=16.7,resCooldown=3;
const pixelRatio=()=>Math.min(devicePixelRatio,quality?1.35:.85)*resScale;
let slowAtFloor=0;
function adaptResolution(rawMs:number,dt:number){
  if(mode!=='playing'||qualityMode==='high'||(import.meta.env.DEV&&(window as any).__lockRes))return;
  // A single long frame (a hitch) counts, but only so much.
  frameEma+=(Math.min(rawMs,100)-frameEma)*.05;resCooldown-=dt;if(resCooldown>0)return;
  // Still too slow at the lowest resolution: the expensive extras go too, once.
  if(resScale<=.5&&frameEma>26&&quality){slowAtFloor+=dt;if(slowAtFloor>3){slowAtFloor=0;setQuality('performance');notice('Switched to PERFORMANCE rendering to keep the frame rate up. Change it in the pause menu.');resCooldown=4;return;}}
  // GPU time follows the pixel count (the square of the scale): aim straight for about
  // 15 ms, in steps of a twentieth, and only outside a dead band so it never hunts.
  if(frameEma<=19&&(frameEma>=13||resScale>=1))return;
  const next=Math.round(THREE.MathUtils.clamp(resScale*Math.sqrt(15/frameEma),.5,1)*20)/20;
  if(next===resScale)return;
  resCooldown=next<resScale?1:3;resScale=next;frameEma=15;
  renderer.setPixelRatio(pixelRatio());composer.setPixelRatio(renderer.getPixelRatio());resize();
}
/** The death card's body rotates; under each, one of the Rules as a hint. */
const DEATHS=[
  {title:'You looked away.',copy:'Something cold touched your shoulder. The chapel fell silent.<br><i>An eye in the dark sees nothing.</i>'},
  {title:'They found you at first light.',copy:'Kneeling at the rail. Your eyes were open.<br><i>Still water will serve the watcher as an eye.</i>'},
  {title:'It was already within reach.',copy:'Watching could not save you then.<br><i>Let none come within an arm’s length.</i>'},
];
function kneelAtRail(){kneelTime=0;standHold=0;kneelFrom.copy(player);}
function standUp(){kneelTime=-1;standHold=0;player.set(KNEEL_EYE.x,1.68,KNEEL_EYE.z);}
/** One of the Veiled reached arm's length before first light. */
function caughtByVeiled(i:number){
  const figure=world!.veiledFigures[i];camera.lookAt(figure.position.x,1.45,figure.position.z);
  story?.stopVoice();deathNote={title:'It was within reach.',copy:'Watching could not save you then.<br><i>Let none come within an arm’s length.</i>'};
  caughtTime=1.15;setMode('caught');sound.death();$('damage').style.opacity='.55';
}
const timeInChapel=()=>`${Math.floor(elapsed/60)}:${String(Math.floor(elapsed%60)).padStart(2,'0')} IN THE CHAPEL · ${blinkCount} BLINKS`;
/** The night is over: its ending card. Beginning again starts a fresh night. */
function ending(label:string,title:string,copy:string){
  story?.stopVoice();setMode('won');if(document.pointerLockElement)document.exitPointerLock();
  $('ending-label').textContent=label;$('ending-title').textContent=title;$('ending-copy').innerHTML=copy;$('stats').textContent=timeInChapel();
  $('retry').innerHTML='BEGIN THE NIGHT AGAIN <span>↗</span>';
}
/** Ending A: Ellis signs beneath Ambrose's last line. */
function endWatchKept(){
  sequence='kept';sequenceTime=0;
  $('book-left').innerHTML=SIGNED.left;$('book-right').innerHTML=SIGNED.right;$('book-count').textContent='';$('book-next').textContent='';
  const view=$('book-view');view.classList.add('signing');view.classList.remove('hidden');void view.offsetWidth;view.classList.add('open');
}
/** Ending B: out through the gate into the morning, without signing. */
let cinematicKind:'gate'|'first-light'|'all-eyes'='gate';
const ALL_EYES='For the first time in thirteen hundred years, the watch was not kept alone.';
/** Ending D: the gate opens on the village that came up the hill at the passing bell. */
function endAllEyes(){
  setMode('cinematic');cinematicKind='all-eyes';cinematicTime=0;if(document.pointerLockElement)document.exitPointerLock();
  hands?.hide();if(world)world.sepulchre.lantern.visible=false;
  $('fade').classList.add('on');sound.gate();
}
function endFirstLight(){
  setMode('cinematic');cinematicKind='first-light';cinematicTime=0;if(document.pointerLockElement)document.exitPointerLock();
  hands?.hide();if(world)world.sepulchre.lantern.visible=false;
  $('fade').classList.add('on');sound.gate();
}
// The open-gate ending: the gate swings out, and something is waiting on the threshold.
let cinematicTime=0;
function endOpenGate(){
  setMode('cinematic');cinematicKind='gate';cinematicTime=0;hands?.hide();if(world)world.sepulchre.lantern.visible=false;if(document.pointerLockElement)document.exitPointerLock();
  $('fade').classList.add('on');sound.gate();
}
function cinematic(dt:number){
  cinematicTime+=dt;
  if(cinematicKind==='all-eyes'){
    // From the threshold: the porch and the path full of lanterns in the grey morning.
    if(cinematicTime>1.2&&cinematicTime-dt<=1.2&&world){
      world.gateHinge.rotation.y=-1.15;world.clearWeather(true);
      camera.position.set(.15,1.6,14.2);camera.lookAt(0,1.25,22);camera.updateMatrixWorld();
      $('fade').classList.remove('on');sound.score?.birds(true);
    }
    if(cinematicTime>9.5){sound.score?.birds(false);sound.score?.crowd(false);ending('ALL EYES','The watch is not kept alone.',`Ellis opens the gate to the village that came up the hill at the passing bell.<br>${ALL_EYES}`);}
    return;
  }
  if(cinematicKind==='first-light'){
    // A cold morning. The gate swings shut on its spring; through the bars the red lamp burns over an empty rail.
    if(cinematicTime>1.2&&cinematicTime-dt<=1.2&&world){
      world.gateHinge.rotation.y=0;world.clearWeather(true);world.hideAmbrose(true);world.showRailBook(false);
      camera.position.set(.25,1.62,17.6);camera.lookAt(.15,1.45,4);camera.updateMatrixWorld();
      $('fade').classList.remove('on');sound.score?.birds(true);sound.gate();
    }
    if(cinematicTime>9.5){sound.score?.birds(false);ending('FIRST LIGHT','No one kept the watch the following night.','');sound.snuff(player.x,player.z);}
    return;
  }
  if(cinematicTime>1&&cinematicTime-dt<=1&&world){
    world.gateHinge.rotation.y=-1.05;cherubs?.showNineteenth(.05,15.2,0);
    camera.position.set(.3,1.32,17.15);camera.lookAt(.02,.62,15.2);camera.updateMatrixWorld();
    world.lightning(.8);sound.score?.thunder(.8);$('fade').classList.remove('on');
  }
  if(cinematicTime>7.5){
    setMode('dead');
    $('ending-label').textContent='THE OPEN GATE';$('ending-title').textContent='You left in the dark.';
    $('ending-copy').innerHTML='Saint Orison’s Chapel was found open on the morning of the 18th of April.<br>Its statues have not been recovered.';
    $('stats').textContent=`${Math.floor(elapsed/60)}:${String(Math.floor(elapsed%60)).padStart(2,'0')} IN THE CHAPEL · ${blinkCount} BLINKS`;
    $('retry').innerHTML='TRY AGAIN FROM THE ARCHIVE <span>↗</span>';
  }
}
function notice(text:string){$('notice').textContent=text;$('notice').style.opacity='1';clearTimeout(noticeTimeout);noticeTimeout=window.setTimeout(()=>$('notice').style.opacity='0',4000);}
let objectiveTimer=0;
/** The objective shows in full, then dims; Tab or a reminder brings it back. */
function showObjective(seconds:number){objectiveTimer=seconds;$('objective').style.opacity='1';}
function subtitle(text:string,duration=6){$('subtitle').textContent=text;$('subtitle').style.opacity='1';subtitleTimer=duration;}
function setMode(next:Mode){mode=next;onTitle=next==='menu';updateMenuSound();show('menu',next==='menu');show('hud',next==='playing');$('fade').classList.toggle('on',false);show('pause',next==='paused');show('ending',next==='dead'||next==='won');keys.clear();hold=0;useTapped=false;}
function reset(resumeCheckpoint=false){
  const chapter4=resumeCheckpoint?checkpoint.chapter4:0;
  // The Strepitus trips the supply: a checkpoint after it resumes in the dark.
  powered=resumeCheckpoint&&checkpoint.powered&&chapter4<2;hasKey=resumeCheckpoint&&checkpoint.hasKey;hasOil=resumeCheckpoint&&checkpoint.hasOil;hasLampKey=hasKey;stage=hasKey?2:powered?1:0;readNote=false;secondIntro=false;elapsed=0;blinkCount=0;eye=1;blinkTime=0;blinkCooldown=0;grace=resumeCheckpoint?5:OPENING_TIMING.angelWake;lightOn=powered;yaw=0;pitch=0;player.set(0,1.68,START_Z);hold=0;station=null;
  const pastTenebrae=resumeCheckpoint&&(powered||hasKey);
  horror.reset(pastTenebrae);sound.reset();snuffed.clear();relit.clear();torchDrawn=pastTenebrae;torch.reset(powered);walking=false;show('light-prompt',false);
  if(pastTenebrae)world?.candleLights.forEach((_,i)=>snuffed.add(i));
  if(chapter4===3){player.set(1.7,1.68,-10.95);yaw=0;}
  else if(chapter4===2){player.copy(SEPULCHRE_STAND);yaw=Math.PI;}
  else if(resumeCheckpoint&&hasKey){player.set(-11.2,1.68,7);yaw=-Math.PI/2;}else if(resumeCheckpoint&&powered){player.set(11.5,1.68,-7);yaw=Math.PI/2;}
  kneelTime=-1;standHold=0;flinching=false;sequence='';vigil?.stop();$('book-view').classList.remove('signing');if(world)world.sepulchre.lantern.visible=true;if(!resumeCheckpoint)story?.resetChapterFour();
  angels.forEach(a=>a.reset());cherubs?.reset();if(powered)angels[0].active=true;if(hasKey)angels[1].active=true;
  if(world){world.stations.find(s=>s.id==='key')!.object.visible=!hasKey;world.stations.find(s=>s.id==='oil')!.object.visible=!hasOil;world.stations.find(s=>s.id==='gate')!.object.position.y=0;world.moon.shadow.needsUpdate=true;}
  if(!story)$('objective').textContent=objectives[stage];$('blink').classList.remove('closed');$('damage').style.opacity='0';
  $('note-view').classList.remove('open');$('note-view').classList.add('hidden');$('chapter-card').classList.remove('show');
}
async function lock(){
  try{await canvas.requestPointerLock();}catch{notice('Click the scene to capture your mouse. Escape releases it.');}
}
function start(resumeCheckpoint=false){if(!ready)return;story?.stopVoice();way?.reset();recalling=false;recallRest=0;if(!resumeCheckpoint)clearCheckpoint();reset(resumeCheckpoint);setMode('playing');sound.start();void lock();
  if(!story)subtitle('The chapel remembers you.',6);else if(resumeCheckpoint){story.resume(powered,hasKey,checkpoint.chapter4,hasOil);subtitle('The chapel remembers you.',6);}else story.start();
}
function pause(){if(mode!=='playing')return;showQuality();setMode('paused');if(document.pointerLockElement)document.exitPointerLock();sound.pause();}
function resume(){if(mode!=='paused')return;setMode('playing');grace=Math.max(grace,1);sound.start();void lock();}
function title(){story?.stopVoice();setMode('menu');if(document.pointerLockElement)document.exitPointerLock();sound.pause();reset();}
function finish(won:boolean){
  if(mode!=='playing'&&mode!=='caught')return;story?.stopVoice();setMode(won?'won':'dead');if(document.pointerLockElement)document.exitPointerLock();
  const note=won?null:deathNote??DEATHS[deaths++%DEATHS.length];deathNote=null;
  $('ending-label').textContent=won?'YOU SURVIVED THE VIGIL':'THE VIGIL IS OVER';$('ending-title').textContent=won?'You kept watching.':note!.title;
  $('ending-copy').innerHTML=won?'The gate gives way. Cold air fills your lungs.<br>Behind you, the stone is perfectly still.':note!.copy;
  $('stats').textContent=`${Math.floor(elapsed/60)}:${String(Math.floor(elapsed%60)).padStart(2,'0')} IN THE CHAPEL · ${blinkCount} BLINKS`;
  $('retry').innerHTML=won?'ENTER AGAIN <span>↗</span>':`${checkpoint.powered||checkpoint.chapter4?'CONTINUE FROM CHECKPOINT':'TRY AGAIN'} <span>↗</span>`;
  if(won)sound.complete();else{$('damage').style.opacity='0';}
}
function caught(angel:Angel){
  // Proximity can be fatal while the angel is watched, but visible stone must
  // remain still even as the death sequence begins.
  if(!angel.observed){angel.setPose(3);angel.group.rotation.y=Math.atan2(player.x-angel.group.position.x,player.z-angel.group.position.z);if(world)world.moon.shadow.needsUpdate=true;}
  story?.stopVoice();camera.lookAt(angel.group.position.x,2.36,angel.group.position.z);caughtTime=1.15;setMode('caught');sound.death();$('damage').style.opacity='.55';
}
/** Both lids cover the whole rendered view (the closing transition has finished). */
function lidsShut(){const [top,bottom]=Array.from($('blink').children).map(lid=>lid.getBoundingClientRect());return top.top<=0&&top.bottom>=innerHeight/2&&bottom.top<=innerHeight/2&&bottom.bottom>=innerHeight;}
/** Open the eyes after remembering; a short rest before it can be done again. */
function stopRecall(){if(!recalling)return;recalling=false;recallRest=RECALL_REST;eye=1;if(blinkTime<=0&&!flinching)$('blink').classList.remove('closed');}
function blink(){if(mode!=='playing'||recalling||blinkTime>0||blinkCooldown>0)return;blinkTime=.29;blinkCooldown=.9;eye=1;blinkCount++;$('blink').classList.add('closed');sound.blink();}
/** The quality buttons' text; in AUTO, how much of full resolution is drawn right now. */
function showQuality(){$('quality-menu').textContent=$('quality-pause').textContent=`QUALITY: ${qualityMode.toUpperCase()}${qualityMode==='auto'&&resScale<1?` · ${Math.round(resScale*100)}%`:''}`;}
function setQuality(next:QualityMode){qualityMode=next;quality=next!=='performance';try{localStorage.setItem('blinkless:quality',next);}catch{/* private mode */}
  camera.userData.reflectionEnabled=quality;resScale=1;frameEma=16.7;resCooldown=3;slowAtFloor=0;renderer.setPixelRatio(pixelRatio());composer.setPixelRatio(renderer.getPixelRatio());if(world)world.reflection.visible=quality;bloom.enabled=quality;showQuality();resize();}
function toggleQuality(){setQuality(qualityMode==='auto'?'high':qualityMode==='high'?'performance':'auto');}
/** V: fill the screen, or go back to the window. The browser's own Escape also leaves fullscreen. */
function toggleFullscreen(){
  if(document.fullscreenElement){void document.exitFullscreen();return;}
  document.documentElement.requestFullscreen({navigationUI:'hide'}).catch(()=>notice('The browser refused fullscreen. F11 may still work.'));
}
function toggleSound(){
  sound.mute(!sound.muted);menuSound.mute(sound.muted);const label=sound.muted?'SOUND OFF':'SOUND ON';
  $('sound-pause').textContent=label;const button=$('sound-menu');button.classList.toggle('muted',sound.muted);button.setAttribute('aria-pressed',String(!sound.muted));
  button.setAttribute('aria-label',sound.muted?'Sound off. Click to turn on.':'Sound on. Click to mute.');button.querySelector('.sound-label')!.textContent=label;
}
$('begin').onclick=()=>start();$('resume').onclick=resume;$('restart').onclick=()=>{clearCheckpoint();start();};$('exit-menu').onclick=title;$('ending-menu').onclick=title;
$('retry').onclick=()=>{const cp=mode==='dead';if(!cp)clearCheckpoint();start(cp);};
$('how').onclick=()=>show('instructions',true);$('close-how').onclick=()=>show('instructions',false);
$('credits-menu').onclick=()=>show('credits',true);$('story-menu').onclick=()=>tellStory(sound.muted,true);$('credits-close').onclick=()=>show('credits',false);
for(const id of ['quality-menu','quality-pause'])$(id).onclick=toggleQuality;
for(const id of ['sound-menu','sound-pause'])$(id).onclick=toggleSound;
$<HTMLInputElement>('sensitivity').oninput=e=>sensitivity=Number((e.target as HTMLInputElement).value);
$<HTMLInputElement>('auto-blink').onchange=e=>autoBlink=(e.target as HTMLInputElement).checked;
canvas.addEventListener('click',()=>{if(mode==='playing'&&!document.pointerLockElement)void lock();});
// A left click does what E does: it reads, turns a page, or uses what the prompt names.
canvas.addEventListener('mousedown',e=>{
  if(e.button!==0||mode!=='playing'||document.pointerLockElement!==canvas)return;
  if(story?.beat==='reading')story.closeNote();else if(story?.page)story.closePage();else if(story?.bookOpen)story.turn(1);else{keys.add('KeyE');useTapped=true;}
});
window.addEventListener('mouseup',e=>{if(e.button===0)keys.delete('KeyE');});
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&mode==='playing')pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();lastTime=performance.now();});
window.addEventListener('blur',pause);
window.addEventListener('keydown',e=>{
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(e.code)&&mode==='playing')e.preventDefault();
  if(e.repeat)return;
  // V works everywhere: title, pause, and with the Book or a note open.
  if(e.code==='KeyV'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){toggleFullscreen();e.preventDefault();return;}
  if(mode==='playing'&&story?.beat==='reading'&&['KeyE','Escape','Space','Enter'].includes(e.code)){story.closeNote();e.preventDefault();return;}
  if(mode==='playing'&&story?.page&&['KeyE','Escape','Space','Enter'].includes(e.code)){story.closePage();e.preventDefault();return;}
  if(mode==='playing'&&story?.bookOpen){
    if(['KeyE','KeyD','ArrowRight','Space'].includes(e.code))story.turn(1);else if(['KeyA','KeyQ','ArrowLeft'].includes(e.code))story.turn(-1);else if(['Escape','Enter'].includes(e.code))story.closeBook();
    e.preventDefault();return;
  }
  keys.add(e.code);if(e.code==='KeyE')useTapped=true;if(e.code==='Escape'){if(mode==='playing')pause();else if(mode==='paused')resume();}
  if(mode!=='playing')return;if(e.code==='Space')blink();
  if(e.code==='KeyF'){if(story?.carrying)subtitle('Your hands are full. The lantern will have to do.',3);else{lightOn=!lightOn;sound.flashlight(lightOn&&!torchDrawn);if(lightOn)torchDrawn=true;}}
  if(e.code==='KeyH')document.body.classList.toggle('clean');
  if(e.code==='Tab'){e.preventDefault();showObjective(5);}
  if(e.code==='KeyQ'&&!e.repeat&&!recalling&&recallRest<=0&&blinkTime<=0){recalling=true;recallTime=0;$('blink').classList.add('closed');sound.blink();}
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyQ')stopRecall();});
window.addEventListener('mousemove',e=>{
  menuMouse={x:e.clientX/innerWidth-.5,y:e.clientY/innerHeight-.5};
  if(mode!=='playing'||document.pointerLockElement!==canvas||story?.beat==='reading'||story?.bookOpen||story?.page)return;
  yaw-=e.movementX*.0018*sensitivity;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.0018*sensitivity,-1.35,1.35);
});
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);const pr=renderer.getPixelRatio();film.uniforms.texel.value.set(1/(innerWidth*pr),1/(innerHeight*pr));}
window.addEventListener('resize',resize);
// Chapter IV stations appear only when the story has a use for them.
const AFTER_LIGHT=['strepitus','carry','lowered','relight','kneel','vigil','dawn','choice','kept','broken'];
function interaction(dt:number){
  // A tap of E can be released before the next frame; quick actions still take it.
  const tapped=useTapped;useTapped=false;
  if(!world)return;station=null;camera.getWorldDirection(direction);
  let best=2.1;const beat=story?.beat;
  for(const s of world.stations){
    if(s.id==='key'&&hasKey)continue;if(s.id==='oil'&&hasOil)continue;if(s.id==='note'&&story&&!(story.beat==='arrival'||story.beat==='approach'))continue;if(s.id==='gate'&&world.gateHinge.rotation.y< -.05)continue;
    if(s.id==='light'&&(!story||AFTER_LIGHT.includes(beat!)))continue;if(s.id==='windlass'&&!story)continue;if(s.id==='lamp'&&beat!=='lowered')continue;if(s.id==='rail'&&beat!=='kneel')continue;if(s.id==='sign'&&beat!=='choice')continue;
    const delta=scratchDelta.copy(s.position).sub(camera.position),d=delta.length();if(d<best&&delta.normalize().dot(direction)>.65){station=s;best=d;}
  }
  show('interaction',!!station);
  if(!station){hold=0;$('reticle').classList.remove('interactive');return;}
  // Not yet possible (the archive before the power, the gate before the key): the prompt
  // still says why, but shows no key, because holding E would do nothing.
  const locked=(station.id==='book'&&!powered)||(station.id==='key'&&!powered)||(station.id==='power'&&powered)||(station.id==='gate'&&!hasKey)||
    (station.id==='light'&&beat!=='hidden')||(station.id==='lamp'&&!story?.oil)||(station.id==='windlass'&&beat!=='carry');
  $('interaction').classList.toggle('locked',locked);$('reticle').classList.toggle('interactive',!locked);
  const label=$('interaction').querySelector('span')!;
  label.textContent=station.id==='book'&&!powered?'TOO DARK TO READ':station.id==='power'&&powered?'POWER RESTORED':station.id==='key'&&!powered?'THE ARCHIVE LOCK NEEDS POWER':station.id==='gate'&&!hasKey?'LOCKED · FIND THE GATE KEY':station.id==='gate'&&story&&story.beat!=='dawn'&&story.beat!=='choice'?'HOLD TO LEAVE WITHOUT HIM':
    station.id==='light'&&beat!=='hidden'?'A CANDLE, STILL BURNING':
    station.id==='windlass'?(beat==='carry'?station.label:beat==='lowered'?'THE LAMP IS DOWN':AFTER_LIGHT.includes(beat!)?'THE LAMP IS BURNING':hasLampKey?'THE WINDLASS · BRING THE HIDDEN LIGHT':'THE LAMP’S WINDLASS · LOCKED'):
    station.id==='lamp'&&!story?.oil?'THE LAMP IS DRY · FETCH THE OIL':
    station.id==='letter'&&story?.letterRead?'WAKELIN’S LETTER · READ AGAIN':station.id==='letter'?'BREAK THE SEAL':
    station.id==='bell'?(story?.bellRung?'THE PASSING BELL':story?.letterRead&&story.canRing?'HOLD TO RING THE PASSING BELL':'THE PASSING BELL'):station.label;
  // The windlass keeps its progress: crank, stop, turn, check, crank again.
  if(station.id==='windlass'){$('interact-progress').style.width=`${(story?.lowering??0)*100}%`;if(keys.has('KeyE')&&beat==='carry')story!.crank(dt);return;}
  if(!keys.has('KeyE')&&!tapped){hold=0;$('interact-progress').style.width='0';return;}
  if(station.id==='note'&&story&&!(story.beat==='arrival'||story.beat==='approach'))return;
  if(locked)return;
  const seconds=station.id==='power'?1.4:station.id==='gate'?(story&&story.beat!=='dawn'&&story.beat!=='choice'?5:2.4):station.id==='oil'?.35:station.id==='light'?1.2:station.id==='lamp'?2.2:station.id==='rail'?1:station.id==='sign'?1.6:station.id==='bell'?(story?.letterRead&&story.canRing?2.4:.25):station.id==='letter'?.6:.25;
  // Released already: a tap is enough for quick actions; held ones (power, gate, bell) need the hold.
  if(!keys.has('KeyE')){if(seconds>TAP_SECONDS){hold=0;$('interact-progress').style.width='0';return;}hold=seconds;}
  else hold+=dt;
  $('interact-progress').style.width=`${Math.min(1,hold/seconds)*100}%`;
  if(hold<seconds)return;hold=0;keys.delete('KeyE');
  if(station.id==='light'){
    // The light needs both eyes and one hand: the flashlight goes away.
    story?.takeLight();lightOn=false;
  }else if(station.id==='lamp'){
    story?.lightLamp();
  }else if(station.id==='rail'){
    story?.kneel();
  }else if(station.id==='sign'){
    if(story?.sign())endWatchKept();
  }else if(station.id==='power'){
    powered=true;checkpoint.powered=true;stage=1;angels[0].active=true;grace=3;if(story)story.onPower();else sound.switch();subtitle('The service lights are on. The archive lock released.',6);if(!story)$('objective').textContent=objectives[stage];
  }else if(station.id==='key'){
    hasKey=true;hasLampKey=true;checkpoint.hasKey=true;stage=2;station.object.visible=false;angels[1].active=true;grace=2;
    if(story)story.onKeys();else{sound.switch();subtitle('A second set of footsteps. You are not alone on the way back.',7);$('objective').textContent=objectives[stage];}
  }else if(station.id==='book'){
    story?.openBook();
  }else if(station.id==='oil'){
    hasOil=true;checkpoint.hasOil=true;station.object.visible=false;story?.onOil();
  }else if(station.id==='letter'){
    story?.openLetter();
  }else if(station.id==='cylinder'){
    story?.playLastCylinder();
  }else if(station.id==='bell'){
    story?.ringBell();
  }else if(station.id==='photo'||station.id==='cards'||station.id==='jar'||station.id==='movement'||station.id==='portrait'){
    story?.examine(station.id,powered);
  }else if(station.id==='gate'){
    if(story){const way=story.openGate();if(way==='open-gate')endOpenGate();else if(way==='all-eyes')endAllEyes();else endFirstLight();}else{(station.object as THREE.Object3D).position.y=4;sound.gate();finish(true);}
  }else{
    readNote=true;story?.interact('note');
  }
}
// Ellis's hands: the right carries the light (the Sepulchre lantern by its handle,
// or the flashlight), the left reaches for whatever is being used.
const LEFT_SHOULDER=new THREE.Vector3(-.21,-.25,.04);
function poseHands(dt:number){
  if(!hands||!world)return;
  if(story?.carrying){
    // Held out before Ellis by its wire handle, palm down: the handle runs through the
    // closed fist, the elbow out to the side so the lantern hangs clear of the arm.
    const s=Math.sin(walkTime*.5),hold=new THREE.Vector3(.14+s*.01,Math.abs(s)*.012,-.44);
    hands.set('right',{wrist:hold.add(LANTERN_WRIST),finger:LANTERN_FINGER,back:LANTERN_BACK,elbow:LANTERN_ELBOW,grip:1,thumb:1});
  }else if(torch.group.visible){
    const g=torch.group;g.updateMatrix();
    const dir=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z).applyQuaternion(g.quaternion).normalize();
    const grip=new THREE.Vector3(0,0,.055).applyMatrix4(g.matrix);
    hands.set('right',{wrist:grip.add(new THREE.Vector3(.066,-.043,.01).applyQuaternion(g.quaternion)),finger:dir(-.5,.8,0),back:dir(.8,.5,0),grip:.9});
  }else hands.set('right',null);
  if(mode==='playing'&&station&&keys.has('KeyE')&&kneelTime<0){
    const cranking=station.id==='windlass'&&story?.beat==='carry',pulling=station.id==='bell';
    const target=camera.worldToLocal(cranking?world.crankHandle.getWorldPosition(new THREE.Vector3()):pulling?world.annex.sally.getWorldPosition(new THREE.Vector3()):station.position.clone());
    const reach=target.sub(LEFT_SHOULDER),dir=reach.clone().normalize(),wrist=LEFT_SHOULDER.clone().addScaledVector(dir,reach.length()-.09);
    hands.set('left',{wrist,finger:dir,back:new THREE.Vector3(0,1,.15).normalize(),grip:cranking||pulling?1:Math.min(1,.25+hold*.9)});
  }else hands.set('left',null);
  hands.update(dt);
  if(story?.carrying)hangLantern();else hands.shade(null);
}
// The Sepulchre lantern hangs plumb from the fist by its handle, swaying a little as
// Ellis walks; its roof keeps the flame's glare off the hand that holds it.
const LANTERN_TOP=.505,LANTERN_ROOF=.393,LANTERN_SCALE=.75;
/** The carrying pose (camera space): wrist from the handle, fingers, back of the hand, elbow. */
const LANTERN_WRIST=new THREE.Vector3(.046,.008,.067),LANTERN_FINGER=new THREE.Vector3(-.6,.2,-.75).normalize(),LANTERN_BACK=new THREE.Vector3(.2,1,.2).normalize(),LANTERN_ELBOW=new THREE.Vector3(1,-.2,.3).normalize();
function hangLantern(){
  if(!hands||!world)return;
  const {lantern,light}=world.sepulchre;
  hands.hang('right',lantern,LANTERN_TOP,LANTERN_SCALE,Math.sin(walkTime*.5)*(walking?.08:.015));
  hands.shade(light,(LANTERN_ROOF-light.position.y)*LANTERN_SCALE);
}
function update(dt:number){
  elapsed+=dt;grace=Math.max(0,grace-dt);blinkCooldown=Math.max(0,blinkCooldown-dt);story?.update(dt);
  if(blinkTime>0){blinkTime-=dt;if(blinkTime<=0)$('blink').classList.remove('closed');}
  if(autoBlink&&blinkTime<=0){eye=Math.max(0,eye-dt/20);if(eye<=0)blink();}
  $('eye-meter').style.width=`${eye*100}%`;$('eye-meter').style.background=eye<.2?'#c59c75':'#c0c5b4';$('eye-label').textContent=eye<.2?'NEED TO BLINK':'EYES OPEN';
  // Nobody runs with the Sepulchre light: the flame would not survive it.
  const running=(keys.has('ShiftLeft')||keys.has('ShiftRight'))&&!story?.carrying;
  forward.set(-Math.sin(yaw),0,-Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));direction.set(0,0,0);
  if(keys.has('KeyW')||keys.has('ArrowUp'))direction.add(forward);if(keys.has('KeyS')||keys.has('ArrowDown'))direction.sub(forward);if(keys.has('KeyD')||keys.has('ArrowRight'))direction.add(right);if(keys.has('KeyA')||keys.has('ArrowLeft'))direction.sub(right);
  // Kneeling: holding a movement key stands Ellis up. Before first light that breaks Rule VI.
  const wantsMove=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].some(k=>keys.has(k));
  if(kneelTime>=0&&!sequence){standHold=wantsMove?standHold+dt:0;if(standHold>.45){const before=story?.beat;standUp();if(before==='vigil')story?.breakWatch();}}
  if(story?.beat==='reading'||story?.bookOpen||story?.page||kneelTime>=0||sequence)direction.set(0,0,0);
  const moving=direction.lengthSq()>0;walking=moving;
  if(moving){direction.normalize().multiplyScalar(dt*(running?3.65:2.25));const pieces=Math.ceil(direction.length()/.08);direction.divideScalar(pieces);
    const clear=(x:number,z:number)=>canStand(x,z,.23)&&angels.every(a=>Math.hypot(a.group.position.x-x,a.group.position.z-z)>.73);
    for(let i=0;i<pieces;i++){if(clear(player.x+direction.x,player.z))player.x+=direction.x;if(clear(player.x,player.z+direction.z))player.z+=direction.z;}
    walkTime+=dt*(running?11:7);stepTime-=dt;if(stepTime<=0){sound.step(running);stepTime=running?.32:.49;}
  }else stepTime=Math.min(stepTime,.1);
  // Stairs and the floors below and above the nave carry the eye with them.
  player.y=floorAt(player.x,player.z)+1.68;
  camera.position.copy(player);camera.position.y+=moving?Math.sin(walkTime)*.022:Math.sin(elapsed*1.7)*.004;camera.rotation.set(pitch,yaw,moving?Math.sin(walkTime*.5)*.003:0,'YXZ');
  // Kneeling at the rail: the body goes down; the eyes can still turn.
  if(kneelTime>=0){kneelTime+=dt;camera.position.lerpVectors(kneelFrom,KNEEL_EYE,THREE.MathUtils.smoothstep(kneelTime,0,1.8));}
  camera.updateMatrixWorld();
  // The blink starts with an 85 ms closing transition. Keep angels frozen
  // until both opaque lids actually cover the entire rendered viewport.
  let eyesClosed=false;
  if(blinkTime>0){
    const [top,bottom]=Array.from($('blink').children).map(lid=>lid.getBoundingClientRect());
    eyesClosed=top.top<=0&&top.bottom>=innerHeight/2&&bottom.top<=innerHeight/2&&bottom.bottom>=innerHeight;
  }
  if(story?.reading)eyesClosed=true;
  // Remembering the way keeps the lids shut: once they cover the view, nothing is watched.
  if(recalling){recallTime+=dt;if(mode!=='playing')stopRecall();else if(recallTime>RECALL_MAX){stopRecall();subtitle('I can’t keep them shut any longer.',3);}else if(lidsShut())eyesClosed=true;}
  recallRest=Math.max(0,recallRest-dt);
  // The Strepitus makes Ellis flinch: the lids close, and everything moves.
  if(story?.flinch){eyesClosed=true;$('blink').classList.add('closed');flinching=true;}
  else if(flinching){flinching=false;if(blinkTime<=0)$('blink').classList.remove('closed');}
  sound.listener(player.x,player.z,forward.x,forward.z);
  // Light guidance: a faint glow at the next goal (src/guide.ts).
  if(guide&&world){const id=story&&mode==='playing'?guideStation(story.beat,hasKey,story.oil):null;guide.update(dt,id?world.stations.find(s=>s.id===id)?.position??null:null,camera.position);}
  // Finding the way: candle compass, the way remembered, Grandad's footprints (src/wayfinding.ts).
  if(way&&world){const id=story&&mode==='playing'?wayStation(story.beat,hasKey,story.oil):null;way.update(dt,camera,id?world.stations.find(s=>s.id===id)?.position??null:null,recalling&&eyesClosed,story?.objectiveText??'');}
  // A lightning flash lights the whole chapel for an instant.
  const lighting:ObservationLighting={ambient:!world?.isPitchBlack||powered||(world?.flash??0)>.3,lights:[]};
  if(!lighting.ambient){
    const lights:SightLight[]=[];
    // Reserve the full beam on the keypress, before the draw animation emits
    // its first photon. Never use the previous frame's torch position here.
    if(lightOn){
      const position=camera.position.clone().add(new THREE.Vector3(.27,-.25,-.68).applyQuaternion(camera.quaternion));
      const direction=camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(12).add(camera.position).sub(position).normalize();
      lights.push({position,direction,angle:flashlight.angle,range:flashlight.distance});
    }
    // Barrel spill fades while the torch lowers, even after its beam switches off.
    if(lightOn||torch.spill.intensity>0)lights.push({position:torch.spill.getWorldPosition(new THREE.Vector3()),range:torch.spill.distance});
    // The Sepulchre light is a small warm circle all round the player.
    if(story?.carrying&&world)lights.push({position:world.sepulchre.light.getWorldPosition(new THREE.Vector3()),range:LANTERN_SIGHT});
    // The guide glow can silhouette a statue: while it shows, it counts as a light.
    if(guide?.sight)lights.push(guide.sight);
    // Glowing footprints count as small lights too.
    if(way)lights.push(...way.sights);
    lighting.lights=lights;
  }
  for(let i=0;i<angels.length;i++){
    const a=angels[i];
    if((story?.allowWake(i)??true)&&shouldAwakenAngel(i,a.seen,{elapsed,powered,hasKey,playerZ:player.z,blackoutStarted:horror.phase!=='quiet'}))a.active=true;
    if(i===1&&powered&&!secondIntro&&player.z>0&&!story){secondIntro=true;a.active=true;subtitle('There were only two statues at the altar. Where is the other one?',6);}
    const oldX=a.group.position.x,oldZ=a.group.position.z;
    if(a.update(dt,camera,eyesClosed,sound,story?.carrying?LANTERN_PACE:hasKey?4.2:3.2,grace<=0,angels,lighting)){caught(a);break;}
    if(world&&(a.group.position.x!==oldX||a.group.position.z!==oldZ))world.moon.shadow.needsUpdate=true;
  }
  if(cherubs?.update(dt,camera,eyesClosed,player,lighting,sound)&&world)world.moon.shadow.needsUpdate=true;
  // Chapter V: the Veiled come on while unwatched; Ambrose and the Book appear while unwatched.
  if(vigil?.active&&mode==='playing'){const reached=vigil.update(dt,camera,eyesClosed,lighting,camera.position,sound);if(reached>=0)caughtByVeiled(reached);}
  if(story&&world&&mode==='playing'){
    if(story.wantsAmbrose&&!isObserved(camera,AMBROSE_BESIDE,eyesClosed,sightBlockers,lighting)){world.placeAmbrose('beside');story.onAmbrosePlaced();}
    if(story.wantsBook&&!isObserved(camera,RAIL_BOOK,eyesClosed,sightBlockers,lighting)){world.showRailBook(true);story.onRailBook();}
    if(story.ambroseHere&&isObserved(camera,AMBROSE_BESIDE,eyesClosed,sightBlockers,lighting))story.onSawAmbrose();
  }
  if(mode==='playing'){
    const events=horror.update(dt,{angels:angels.map(a=>({x:a.group.position.x,z:a.group.position.z,pose:a.pose,observed:a.observed,active:a.active,distance:a.group.position.distanceTo(player)})),running:moving&&running,powered,lightOn});
    for(const event of events){
      if(event==='realization'){sound.realize();story?.onRealization();}
      if(event==='warning'){
        const timing=horror.timing;if(!story?.inChapterOne)sound.warning();grace=Math.max(grace,timing.darkAt-timing.warningAt+timing.flashlightGrace);
        if(powered){
          powered=false;checkpoint.powered=false;stage=hasKey?2:0;
          if(!story)$('objective').textContent=objectives[stage];subtitle('The power just died.',4);
        }
      }
      if(event==='dark'){if(story?.inChapterOne)story.onDark(lightOn);else if(!lightOn)subtitle('My flashlight.',3);}
    }
    world?.candleLights.forEach((light,i)=>{
      if(horror.blackout>0&&!snuffed.has(i)&&candleStrength(light.position.z,horror.blackout)<.3){sound.snuff(light.position.x,light.position.z);snuffed.add(i);}
      // Reverse Tenebrae: each candle catches with a soft breath as the light passes.
      if(story&&story.relight>0&&!relit.has(i)&&relightStrength(light.position.z,story.relight)>.3){relit.add(i);sound.noiseHit(.28,1250+Math.random()*500,.05,light.position.x,light.position.z);}
    });
    // Checkpoints: after the Book, and once the light is in hand after the Strepitus.
    if(story){if(story.beat==='hidden'&&checkpoint.chapter4<1)checkpoint.chapter4=1;if(story.carrying&&story.beat!=='strepitus'&&checkpoint.chapter4<2)checkpoint.chapter4=2;}
    sound.update({fear:horror.fear,aware:horror.aware,blackout:horror.blackout,running:moving&&running});
  }
  film.uniforms.stress.value=horror.fear;
  show('light-prompt',mode==='playing'&&horror.blackout>.55&&!lightOn&&!story?.carrying&&!(story&&story.relight>0));
  $('light-prompt-label').textContent=torchDrawn?'SWITCH ON FLASHLIGHT':'TAKE OUT FLASHLIGHT';
  // Ending A: the page fills the view while Ellis writes; then the night's card.
  if(sequence==='kept'){sequenceTime+=dt;if(sequenceTime>7.2){sequence='';ui.book(false,0);
    if(story?.bellRung){sound.score?.crowd(false);ending('ALL EYES','The watch is not kept alone.',`Ellis signs beneath Ambrose’s last line. Outside, Hollowcombe keeps its lanterns lit until the sun is up.<br>${ALL_EYES}`);}
    else ending('IN SILENTIO VIGILAMUS','The watch is kept.','Ellis takes the watch-cloak from Ambrose’s shoulders and kneels again.<br>The lamp at Saint Orison’s has not gone out.');}}
  if(mode==='playing'&&!sequence&&(kneelTime<0||story?.beat==='choice'))interaction(dt);else{show('interaction',false);useTapped=false;}
  poseHands(dt);
  $('location').textContent=placeName(player.x,player.z);
  sound.score?.crypt(player.y<.5);
  if(objectiveTimer>0){objectiveTimer-=dt;if(objectiveTimer<=0)$('objective').style.opacity='.35';}
  if(subtitleTimer>0){subtitleTimer-=dt;if(subtitleTimer<=0)$('subtitle').style.opacity='0';}
}
function frame(now:number){
  requestAnimationFrame(frame);const raw=(now-lastTime)/1000;lastTime=now;const dt=Math.min(raw,.05);frameMs=frameMs*.96+Math.min(raw*1000,100)*.04;const t=now*.001;
  if(mode==='playing'&&raw<.4)update(dt);
  if(mode==='cinematic')cinematic(dt);
  if(mode==='caught'){
    // Capture stops gameplay updates, but the eyelids must still reopen.
    if(blinkTime>0){blinkTime=Math.max(0,blinkTime-dt);if(blinkTime===0)$('blink').classList.remove('closed');}
    caughtTime-=dt;if(caughtTime<=0)finish(false);
  }
  if(mode==='menu'){
    // Key-art shot: ~32 mm lens, damped mouse parallax, a slow push-in that
    // breathes over two minutes, and a faint handheld drift (summed sines).
    menuCam.x+=(menuMouse.x-menuCam.x)*damp(1.6,dt);menuCam.y+=(menuMouse.y-menuCam.y)*damp(1.6,dt);
    const push=(1-Math.cos(t*.052))*.22;
    camera.position.set(-2.0+menuCam.x*.22+Math.sin(t*.31)*.018,1.6+menuCam.y*.06+Math.sin(t*.47+1.2)*.012,-5.2-push);
    camera.lookAt(-2.55+menuCam.x*.08,2.0+Math.sin(t*.23)*.015,-12);camera.rotation.z+=Math.sin(t*.19)*.0035;film.uniforms.stress.value=0;
  }
  const fov=mode==='menu'?MENU_FOV:PLAY_FOV;if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
  camera.getWorldDirection(forward);
  const playingView=mode==='playing'||mode==='caught';
  const beam=torch.update(mode==='paused'?0:dt,playingView&&lightOn,elapsed,walking,horror.fear);
  flashlight.position.copy(camera.position).add(scratchHand.set(.27,-.25,-.68).applyQuaternion(camera.quaternion));flashlight.target.position.copy(camera.position).addScaledVector(forward,12);
  // Stable light/shadow counts avoid a shader compilation hitch on the first draw.
  flashlight.intensity=playingView&&lightOn?flashlightPower*beam:0;
  // Allocate a valid depth map even with the torch stowed. An uninitialized
  // shadow sampler can invalidate the room's lit materials on a fresh load.
  flashlight.shadow.needsUpdate=flashlight.shadow.map===null||flashlight.intensity>.01;
  fill.position.copy(camera.position);fill.intensity=mode==='menu'?.2:.28*(1-THREE.MathUtils.smoothstep(horror.blackout,0,.8));
  if(world)world.update(mode==='menu'?t:elapsed,powered,horror.blackout,story?.relight??0);film.uniforms.time.value=t%1000;film.uniforms.exposure.value=renderer.toneMappingExposure;
  lightPool?.update(camera);cherubs?.detail(camera);updateLods(camera);adaptResolution(raw*1000,Math.min(raw,.25));
  // Draw nothing until the chapel is complete: every light added while it is
  // still being built would otherwise recompile every material in view.
  renderer.info.reset();if(ready)composer.render();
}
requestAnimationFrame(frame);
/**
 * Through Direct3D a shader is only finished at its first draw, synchronously: drawn all
 * at once, the first frame would freeze the page for many seconds. Draw each distinct
 * material once, alone, a few per tick, so the work is spread out, the page stays
 * responsive and the loading bar moves. Textures upload on the same draws.
 */
async function warmPrograms(){
  const drawn:THREE.Object3D[]=[],seen=new Set<string>(),reps:THREE.Object3D[]=[];
  scene.traverseVisible(o=>{
    const m=o as THREE.Mesh;if(!m.material||!(m.isMesh||(o as THREE.Points).isPoints||(o as THREE.Line).isLine))return;
    // Never hide a mesh that carries a light: the light count would change, and with it every shader.
    let lit=false;o.traverse(c=>{if((c as THREE.Light).isLight)lit=true;});
    if(!lit)drawn.push(o);
    const key=[m.material].flat().map(x=>x.uuid).join()+((o as THREE.SkinnedMesh).isSkinnedMesh?'s':'')+((o as THREE.InstancedMesh).isInstancedMesh?'i':'')+(m.morphTargetInfluences?'m':'');
    if(!seen.has(key)){seen.add(key);reps.push(o);}
  });
  const culled=reps.map(o=>o.frustumCulled);
  drawn.forEach(o=>o.visible=false);
  const target=composer.readBuffer,bar=$('loading-bar');
  for(let i=0;i<reps.length;i++){
    const o=reps[i];o.visible=true;o.frustumCulled=false;
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    o.visible=false;o.frustumCulled=culled[i];
    if(i%3===2){bar.style.width=`${85+15*i/reps.length}%`;await new Promise(r=>setTimeout(r,0));}
  }
  drawn.forEach(o=>o.visible=true);renderer.setRenderTarget(null);
  // The post-processing passes (bloom, output, film) on one last full frame.
  composer.render();
}
async function init(){
  try{
    void sound.preload();
    const tuning=loadTuning();void tuning.then(t=>applyArtTuning(t));
    $('loading-bar').style.width='15%';
    performance.mark('load:start');world=await makeWorld(scene,label=>{$('begin-label').textContent=label.toUpperCase();});vigil=makeVigil(world);$('loading-bar').style.width='65%';
    performance.mark('load:world');$('begin-label').textContent='AWAKENING THE ANGELS';angels=await loadAngels(scene);cherubs=await loadCherubs(scene);hands=await loadHands(camera);$('loading-bar').style.width='100%';
    applyTuning(scene,await tuning);
    story=new Story(world,sound,horror,angels,ui,player);guide=makeGuide(scene);way=makeWayfinding(scene);
    {let saved:string|null=null;try{saved=localStorage.getItem('blinkless:quality');}catch{/* private mode */}if(saved==='auto'||saved==='high'||saved==='performance')setQuality(saved);}story.cherubs=cherubs;story.hand=camera;
    // The Strepitus trips the supply (the line comes once the flinch is over) and holds every statue a moment.
    story.host={tripPower(){if(!powered)return;powered=false;window.setTimeout(()=>subtitle('The power just died.',4),1300);},grace(seconds){grace=Math.max(grace,seconds);},
      beginVigil(){kneelAtRail();vigil?.start(KNEEL_EYE);checkpoint.chapter4=Math.max(checkpoint.chapter4,3);},endVigil(){vigil?.stop();}};
    performance.mark('load:figures');
    // The wet floor reflects only what reads in a faint reflection (statues, flames, glowing
    // glass), on its own layer: not the whole chapel twice. Lights join that layer too, or the
    // reflection would see a different number of lights and need shaders of its own.
    world.reflection.getReflectionCamera(camera).layers.set(REFLECTED_LAYER);
    scene.traverse(o=>{
      if((o as THREE.Light).isLight){o.layers.enable(REFLECTED_LAYER);return;}
      const m=(o as THREE.Mesh).material as THREE.Material|THREE.Material[]|undefined;if(!m)return;
      const mats=[m].flat(),glow=(o as THREE.Points).isPoints||mats.some(x=>(x as THREE.ShaderMaterial).uniforms?.lampLife);
      if(glow||REFLECTED.test(mats.map(x=>x.name).join(' ')))o.layers.enable(REFLECTED_LAYER);
    });
    // Distance detail for every heavy scan (src/lod.ts): the pews always, the rest when far.
    await lodReady;
    scene.traverse(o=>{
      // Only the loaded scans and props: merged architecture sits at the origin and must keep every edge.
      const mesh=o as THREE.Mesh;if(!mesh.isMesh||!mesh.geometry||!/^(pew|angel|ambrose|prop|sanctuary\.veiled)/.test([mesh.material].flat()[0]?.name??''))return;
      const g=mesh.geometry,tris=(g.index?g.index.count:g.attributes.position?.count??0)/3;
      if(tris<15000||[mesh.material].flat().some(x=>x.transparent))return;
      if((mesh as THREE.InstancedMesh).isInstancedMesh)addLod(mesh,.5,0);else addLod(mesh,.3,LOD_DISTANCE);
    });
    if(import.meta.env.DEV)console.info('distance detail',lodStats());
    // A fixed budget of point lights (src/lightpool.ts): the shaders never grow with the candles.
    lightPool=makeLightPool(scene,POINT_LIGHT_BUDGET,SPOT_LIGHT_BUDGET);lightPool.update(camera);
    // The churchyard's sky light, filtered once now rather than on its first sight.
    {const pm=new THREE.PMREMGenerator(renderer);world.annex.setSkyLight(pm.fromCubemap(world.annex.skyCube).texture);pm.dispose();}
    // Compile every shader in the background (parallel where the browser allows), with
    // the hidden pieces of the later chapters shown so they are compiled too.
    world.moon.shadow.needsUpdate=true;camera.updateMatrixWorld();torch.group.visible=true;world.annex.warm(true);
    // Compile for the target the frame is really drawn into: the composer's buffer takes
    // its own shader variants (no tone mapping, linear colour). Compiled for the screen,
    // every one would be built again, synchronously, on the first frame.
    renderer.setRenderTarget(composer.readBuffer);
    await renderer.compileAsync(scene,camera);
    renderer.setRenderTarget(null);
    $('begin-label').textContent='LIGHTING THE CANDLES';
    await warmPrograms();
    world.annex.warm(false);torch.group.visible=false;performance.mark('load:compiled');
    ready=true;canvas.classList.remove('loading');$<HTMLButtonElement>('begin').disabled=false;$('begin-label').textContent='ENTER THE CHAPEL';
    if(matchMedia('(pointer:coarse)').matches)show('mobile-warning',true);
  }catch(error){console.error(error);$('begin-label').textContent='RELOAD TO TRY AGAIN';$<HTMLButtonElement>('begin').disabled=false;$('begin').onclick=()=>location.reload();notice('An asset could not load. Reload to retry.');}
}
void init();
// Local development instrumentation supports reproducible visibility, collision and completion tests.
if(import.meta.env.DEV){
  (window as any).__game={
    snapshot:()=>({ready,mode,powered,hasKey,hasOil,stage,readNote,elapsed,blinkCount,eye,lightOn,torchDrawn,horror:{aware:horror.aware,fear:horror.fear,phase:horror.phase,blackout:horror.blackout,bpm:horror.bpm},audio:sound.snapshot(),player:player.toArray(),yaw,pitch,fps:Math.round(1000/frameMs),drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,angels:angels.map(a=>({position:a.group.position.toArray(),active:a.active,observed:a.observed,pose:a.pose,bones:a.bones.map(b=>b.name)}))}),
    teleport:(x:number,z:number,angle=0,p=0)=>{player.set(x,floorAt(x,z)+1.68,z);yaw=angle;pitch=p;camera.position.copy(player);camera.rotation.set(p,yaw,0,'YXZ');camera.updateMatrixWorld();},
    start:()=>start(),pause,resume,blink,
    observe:(index:number,active:boolean)=>{angels[index].active=active;},
    getAngels:()=>angels,scene,camera,renderer,composer,THREE,
    setAngel:(index:number,x:number,z:number,active=true)=>{const a=angels[index];a.group.position.set(x,0,z);a.active=active;a.path=[];a.pathTimer=0;},
    setGrace:(v:number)=>grace=v,
    setAutoBlink:(v:boolean)=>autoBlink=v,
    getWorld:()=>world,getCherubs:()=>cherubs,getStory:()=>story,openGate:()=>endOpenGate(),
    /** Jump to a Chapter IV checkpoint: 1 = the Book is read, 2 = the light is in hand. */
    chapterFour:(stage:1|2)=>{clearCheckpoint();checkpoint.powered=checkpoint.hasKey=checkpoint.hasOil=true;checkpoint.chapter4=stage;start(true);},
    /** Jump to the vigil (Chapter V) and optionally fast-forward it by some seconds. */
    chapterFive:()=>{clearCheckpoint();checkpoint.powered=checkpoint.hasKey=checkpoint.hasOil=true;checkpoint.chapter4=3;start(true);},
    getVigil:()=>vigil,
    advanceVigil:(seconds:number)=>story?.advanceVigil(seconds),
    getCheckpoint:()=>({...checkpoint}),
    title,
  };
}
