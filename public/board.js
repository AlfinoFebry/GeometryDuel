import {rig,types,template,clamp,dist,sample,cleanDrawing,W,H} from './ink.js'
import {fighter,line,colors} from './arena.js'
import {createFight,keys,tick} from './combat.js'
import {icon,$,toast} from './ui.js'
import {play} from './sound.js'

export class Board {
  constructor(onChange,onReady) {
    this.onChange=onChange
    const canvas=$('paper')
    canvas.onpointerdown=e=>{
      if(e.button!==0 || this.pointer!=null || this.locked) return
      if(this.entries.length===this.limit) return toast('Out of strokes. Undo one or press Ready.')
      canvas.setPointerCapture(e.pointerId)
      this.pointer=e.pointerId
      this.drawing=[this.point(e)]
      this.selected=-1
      this.paint()
      play('draw')
    }
    canvas.onpointermove=e=>{
      if(this.pointer!==e.pointerId) return
      const list=e.getCoalescedEvents?.()
      for(const move of list?.length?list:[e]) {
        const pt=this.point(move)
        if(dist(pt,this.drawing.at(-1))>1) this.drawing.push(pt)
      }
      if(this.drawing.length>1000) this.drawing=sample(this.drawing,1,520)
      this.paint()
    }
    canvas.onpointerup=e=>{
      if(this.pointer!==e.pointerId) return
      this.drawing.push(this.point(e))
      const points=sample(this.drawing)
      const stroke=cleanDrawing([{points}],1,this.bonus)
      this.cancel()
      if(stroke.length) this.commit([...this.entries,...stroke])
      else this.paint()
    }
    canvas.onlostpointercapture=canvas.onpointercancel=e=>{
      if(this.pointer===e.pointerId) {this.cancel();this.paint()}
    }
    $('undo').onclick=()=>this.undo()
    $('redo').onclick=()=>this.redo()
    $('clear').onclick=()=>this.commit([])
    $('guide').onclick=()=>{
      this.guide=!this.guide
      this.paint()
    }
    $('example').onclick=()=>this.commit(template())
    $('strokeId').onchange=()=>{
      this.selected=Number($('strokeId').value)
      $('type').value=this.entries[this.selected].type
      this.highlight()
    }
    $('type').onchange=()=>{
      const chosen=$('type').value
      this.commit(this.entries.map((e,i)=>i===this.selected?{...e,type:chosen}:e),this.selected)
      this.highlight()
    }
    $('testRig').onclick=()=>this.togglePreview()
    // Some touch browsers suppress the next synthetic click after a pen
    // drag. Complete a tap here, suppressing the duplicate mouse event.
    for(const button of document.querySelectorAll('#studio button')) {
      let start
      button.addEventListener('touchstart',e=>{
        start=e.touches.length===1 && !button.disabled ? e.touches[0] : null
      },{passive:true})
      button.addEventListener('touchend',e=>{
        const end=e.changedTouches[0]
        if(!start || !end || !e.cancelable || start.identifier!==end.identifier) return
        if(Math.hypot(end.clientX-start.clientX,end.clientY-start.clientY)>12) return
        const target=document.elementFromPoint(end.clientX,end.clientY)
        if(!button.contains(target)) return
        e.preventDefault()
        start=null
        button.click()
      },{passive:false})
    }
    $('ready').onclick=()=>{
      if(this.locked||(!this.bonus&&!this.entries.length)) return
      this.locked=true
      this.cancel()
      this.preview=false
      this.refresh()
      onReady(this.entries)
    }
  }
  start(base,bonus,me) {
    this.cancel()
    this.me=me
    this.base=base
    this.bonus=bonus
    this.preview=false
    this.locked=false
    this.limit=bonus?3:6
    this.guide=!bonus
    this.entries=[]
    this.history=[]
    this.future=[]
    this.selected=-1
    $('drawTitle').textContent=bonus?'Gear up!':'Draw your fighter'
    $('type').replaceChildren(...(bonus?types.filter(t=>t!=='Body'&&t!=='Auto'):types).map(t=>new Option(t==='Gear'?'Auto gear':t,t)))
    $('hint').textContent=bonus?'Final round! Add gear near a hand or armor over your body. Your first drawing stays.':'Draw a head, body, arms and legs. Spend spare strokes on gear.'
    $('example').hidden=bonus
    $('guide').hidden=bonus
    this.refresh()
  }
  point(e) {
    const box=$('paper').getBoundingClientRect()
    return [clamp((e.clientX-box.left)/box.width)*W,clamp((e.clientY-box.top)/box.height)*H]
  }
  cancel() {
    this.drawing=null
    this.pointer=null
  }
  commit(next,selected=next.length-1) {
    if(this.locked) return
    this.history.push(this.entries)
    this.future=[]
    this.entries=next
    this.selected=selected
    this.refresh()
  }
  undo() {
    if(this.locked||this.preview||!this.history.length) return
    this.future.push(this.entries)
    this.entries=this.history.pop()
    this.selected=this.entries.length-1
    this.refresh()
  }
  redo() {
    if(this.locked||this.preview||!this.future.length) return
    this.history.push(this.entries)
    this.entries=this.future.pop()
    this.selected=this.entries.length-1
    this.refresh()
  }
  highlight() {
    this.bright=true
    this.paint()
    clearTimeout(this.timeout)
    this.timeout=setTimeout(()=>{this.bright=false;this.paint()},900)
  }
  refresh() {
    const count=this.entries.length
    if(count<this.limit || this.preview || this.locked) $('toast').hidden=true
    const all=[...this.base,...this.entries]
    this.model=rig(all)
    const {stats,gear}=this.model
    $('left').textContent=(this.limit-count)+' / '+this.limit
    $('tally').innerHTML=Array.from({length:this.limit},(_,i)=>'<div class="'+(i<this.limit-count?'':'used')+'"></div>').join('')
    $('hp').textContent=stats.hp+' HP'
    $('equipment').textContent=stats.weapon+(stats.armor?' + Armor':'')+(stats.shield&&stats.weapon!=='Shield'?' + Shield':'')
    $('strokeId').replaceChildren(...(count?this.entries.map((_,i)=>new Option('#'+(i+1),i)):[new Option('–','')]))
    $('strokeId').value=count?this.selected:''
    const last=this.entries[this.selected]
    $('type').value=last?.type|| (this.bonus?'Gear':'Auto')
    const auto=$('type').options[0]
    const guess=gear.find(g=>g.parts.some(e=>e.index===this.base.length+this.selected))?.kind
    auto.textContent=last?'Auto · '+(guess||'Body'):this.bonus?'Auto gear':'Auto'
    $('type').disabled=$('strokeId').disabled=!count||this.locked||this.preview
    $('undo').disabled=!this.history.length||this.locked||this.preview
    $('redo').disabled=!this.future.length||this.locked||this.preview
    $('clear').disabled=!count||this.locked||this.preview
    $('example').disabled=$('guide').disabled=this.locked||this.preview
    $('testRig').disabled=!all.length||this.locked
    $('testRig').innerHTML=this.preview?icon('pencil')+'Back to drawing':icon('play')+'Preview moves'
    $('ready').disabled=!all.length||this.locked
    $('ready').innerHTML=this.locked?'Waiting…':icon('check')+'Ready'
    $('preview').hidden=!this.preview
    $('paper').hidden=this.preview
    this.paint()
    if(!this.locked) this.onChange(this.entries)
  }
  paint() {
    const c=$('paper').getContext('2d')
    c.setTransform(2,0,0,2,0,0)
    c.clearRect(0,0,W,H)
    c.beginPath()
    for(let x=0;x<W;x+=20){c.moveTo(x,0);c.lineTo(x,H)}
    for(let y=0;y<H;y+=20){c.moveTo(0,y);c.lineTo(W,y)}
    c.lineWidth=1;c.strokeStyle='#8494aa38';c.stroke()
    $('guide').setAttribute('aria-pressed',this.guide)
    $('canvasTip').hidden=!!(this.entries.length||this.drawing||this.bonus||this.preview)
    if(this.guide) {
      c.setLineDash([7,9])
      for(const e of template())line(c,e.points,'#a1a6acaa',5)
      c.setLineDash([])
    }
    const color=colors[this.me]
    for(const e of this.base) line(c,e.points,color,10)
    this.entries.forEach((e,i)=>line(c,e.points,this.bright&&i===this.selected?'#1d7d9b':color,10))
    if(this.drawing) line(c,this.drawing,color,10)
  }
  togglePreview() {
    this.preview=!this.preview
    this.refresh()
    if(this.preview) {
      this.testState=createFight([this.model.stats,this.model.stats])
      this.testState.phase='live'
      this.testState.players[0].x=-340
      this.testTicks=0
      this.trail=[]
      this.previewLast=0
      this.previewBank=0
    }
  }
  animate(t) {
    if(!this.preview) return
    const c=$('preview').getContext('2d')
    const s=this.testState
    this.previewBank+=Math.min(.08,(t-this.previewLast)*.001)
    this.previewLast=t
    while(this.previewBank>=1/60) {
      const frame=this.testTicks++%192
      const cmd=frame===30||frame===54?keys.punch:frame===97?keys.heavy:frame>145&&frame<177?keys.guard:0
      tick(s,[cmd,0])
      s.players[0].x=-340;s.shots=[];s.events=[]
      s.time=60
      this.previewBank-=1/60
    }
    c.setTransform(2,0,0,2,0,0)
    c.clearRect(0,0,W,H)
    const blades=this.model.offhand||this.model.stats.weapon==='Scythe'
    const scale=blades?Math.min(1.1,355/(228+this.model.stats.extent)):1.22
    fighter(c,s.players[0],this.model,this.me,s.elapsed,(x,y,z)=>[235+(x+340)*scale,382+y*scale+z*.09],
      scale,1,null,this.trail)
  }
}

