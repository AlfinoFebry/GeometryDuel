import {readSetting,saveSetting} from './storage.js'

let ctx,noise
export let muted=readSetting('muted')==='yes'
export function toggle() {
  muted=!muted
  saveSetting('muted',muted?'yes':'no')
}
export function unlock() {
  if(muted || !window.AudioContext) return
  if(!ctx) {
    ctx=new AudioContext()
    noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
    const arr=noise.getChannelData(0)
    for(let i=0;i<arr.length;i++) arr[i]=Math.random()*2-1
  }
  if(ctx.state==='suspended') ctx.resume()
}

function note(freq,to,duration,volume,delay=0,hiss=false) {
  const t=ctx.currentTime+delay
  const src=hiss?ctx.createBufferSource():ctx.createOscillator()
  const gain=ctx.createGain()
  let target
  if(hiss) {
    src.buffer=noise
    const filter=ctx.createBiquadFilter()
    filter.type='lowpass';filter.Q.value=.68
    src.connect(filter).connect(gain)
    target=filter.frequency
  } else {
    src.connect(gain)
    target=src.frequency
  }
  target.setValueAtTime(freq,t)
  target.exponentialRampToValueAtTime(to,t+duration)
  gain.gain.setValueAtTime(.001,t)
  gain.gain.exponentialRampToValueAtTime(volume,t+.006)
  gain.gain.exponentialRampToValueAtTime(.001,t+duration)
  gain.connect(ctx.destination)
  src.start(t);src.stop(t+duration)
}

export function play(kind,strong=false) {
  if(muted||!ctx) return
  switch(kind) {
    case 'draw': note(2500,1100,.11,.1,0,true);break
    case 'fire':note(4300,310,.2,.34,0,true);note(222,38,.22,.22);break
    case 'land':case 'jump':note(700,300,.15,.18,0,true);break
    case 'swing':case 'dash':note(540,3300,strong?.25:.16,.3,0,true);break
    case 'block':note(1120,750,.17,.09);note(7700,360,.11,.25,0,true);break
    case 'hit':
      note(175,38,strong?.37:.21,.48);note(4200,180,.19,.52,0,true)
      for(let i=0;i<6;i++)note(1500+i*320,190,.06,.12,.025*i,true)
      break
    case 'fight':case 'ko':
      note(171,41,.58,.45);note(3580,65,.4,.35,0,true)
      note(kind==='ko'?140:240,46,.61,.35,.19)
      break
    case 'ready':note(400,650,.12,.08);note(580,880,.13,.09,.08);break
    default:note(590,370,.07,.08);note(1800,480,.07,.09,0,true)
  }
}

