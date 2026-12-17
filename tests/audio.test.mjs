import test from 'node:test'
import assert from 'node:assert/strict'
import * as audio from '../public/game/sound.js'

test('weapon, fire and movement route to AudioNodes, with finite envelope times',t=>{
  let started=0
  class Param {
    setValueAtTime(...args){assert.ok(args.every(Number.isFinite))}
    linearRampToValueAtTime(...args){this.setValueAtTime(...args)}
    exponentialRampToValueAtTime(...args){this.setValueAtTime(...args)}
    setTargetAtTime(...args){this.setValueAtTime(...args)}
  }
  class SoundNode {
    constructor(){
      for(const name of ['gain','frequency','Q','pan','threshold','ratio','knee','attack','release','delayTime','playbackRate'])this[name]=new Param()
    }
    connect(node){assert.ok(node instanceof SoundNode)}
    start(){started++}
    stop(){}
    disconnect(){}
  }
  globalThis.AudioContext=class {
    state='running';destination=new SoundNode();currentTime=1;sampleRate=44100
    createGain(){return new SoundNode()}
    createDynamicsCompressor(){return new SoundNode()}
    createBufferSource(){return new SoundNode()}
    createBiquadFilter(){return new SoundNode()}
    createDelay(){return new SoundNode()}
    createStereoPanner(){return new SoundNode()}
    createOscillator(){return new SoundNode()}
    createBuffer(ch,n){return {getChannelData(){return new Float32Array(n)}}}
    async suspend(){this.state='suspended'}
  }
  t.after(()=>{audio.configure(false,false);delete globalThis.AudioContext})
  audio.configure(true,false);audio.unlock();audio.scene('battle')
  for(const type of ['swing','cast','jump','roll','land','throw','hit','block','break','parry']){
    const last=started
    audio.effect({type,x:380,kind:0,move:'slash'})
    assert.ok(started>last,type)
  }
})
