import {resourceBlob} from './resources';
export {FootstepCadence} from '../src/footsteps.js';
export class GameAudio {
  context:AudioContext|null=null;buffers=new Map<string,Promise<AudioBuffer>>();music:AudioBufferSourceNode|null=null;
  constructor(private assets:any){}
  unlock(){if(!this.context)this.context=new AudioContext();void this.context.resume();if(!this.music&&this.assets?.resources.some((r:any)=>r.slot==='music')){void this.buffer('music').then(buffer=>{if(!this.context||this.music)return;const node=this.context.createBufferSource(),gain=this.context.createGain();node.buffer=buffer;node.loop=true;gain.gain.value=.045;node.connect(gain).connect(this.context.destination);node.start();this.music=node;}).catch(()=>{});}}
  private buffer(slot:string){if(!this.buffers.has(slot)){const r=this.assets.resources.find((r:any)=>r.slot===slot);if(!r)return Promise.reject(new Error('Sound unavailable'));this.buffers.set(slot,resourceBlob(r).then(blob=>blob.arrayBuffer()).then(bytes=>this.context!.decodeAudioData(bytes)));}return this.buffers.get(slot)!;}
  play(slot:string){if(!this.context||this.context.state!=='running')return;const context=this.context,requestedAt=context.currentTime;void this.buffer(slot).then(buffer=>{if(this.context!==context||context.state!=='running'||context.currentTime-requestedAt>.15)return;const node=context.createBufferSource(),gain=context.createGain();node.buffer=buffer;gain.gain.value=slot==='step'?.065:.24;if(slot==='step'){node.playbackRate.value=.9+Math.random()*.16;const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=750;node.connect(filter).connect(gain);}else node.connect(gain);gain.connect(context.destination);node.start();}).catch(()=>{});}
  dispose(){this.music?.stop();this.music=null;void this.context?.close();this.context=null;this.buffers.clear();}
}
