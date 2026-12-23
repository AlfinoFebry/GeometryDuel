import {clamp,mix,lerp} from './ink.js'
import {deform,skeleton,gearPoint,ease,smooth,blades} from './motion.js'

export const colors=['#131318','#e0241c']
const TAU=Math.PI*2
const random=(low,high)=>mix(low,high,Math.random())
const ridge=new Image()
ridge.src='/art/ridge.png'

export function line(c,pts,color,size,soft=true) {
  if(!pts.length) return
  c.beginPath()
  c.lineJoin='round'
  c.lineCap='round'
  c.moveTo(...pts[0])
  for(let i=1;i<pts.length-1;i++) {
    const p=pts[i],next=pts[i+1]
    if(soft) c.quadraticCurveTo(p[0],p[1],(p[0]+next[0])/2,(p[1]+next[1])/2)
    else c.lineTo(...p)
  }
  c.lineTo(...pts.at(-1))
  c.strokeStyle=color;c.lineWidth=size;c.stroke()
}
function spot(c,[x,y],w,h,color,rot=0) {
  c.beginPath()
  c.ellipse(x,y,Math.abs(w),Math.abs(h),rot,0,TAU)
  c.fillStyle=color;c.fill()
}

function ribbon(c,points,w,color) {
  c.beginPath()
  points.forEach(([x,y],i)=>c.lineTo(x,y-w*(1-i/points.length)*.5))
  for(let i=points.length-1;i>=0;i--) c.lineTo(points[i][0],points[i][1]+w*(1-i/points.length)*.5)
  c.closePath()
  c.fillStyle=color;c.fill()
}

function splatter(c,[x,y],size,color,spikes) {
  c.save()
  c.translate(x,y)
  c.scale(size,size)
  c.beginPath()
  const n=spikes.length
  for(let j=0;j<n;j++) {
    const a=j*TAU/n
    const r=spikes[j]
    c.lineTo(Math.cos(a)*r,Math.sin(a)*r)
    c.quadraticCurveTo(Math.cos(a+.08)*.27,Math.sin(a+.08)*.27,Math.cos(a+.14)*.33,Math.sin(a+.14)*.33)
  }
  c.closePath()
  c.fillStyle=color;c.fill()
  c.restore()
}

// Sample the swing in pose time, including between network snapshots. Pause
// with hit-stop and fade out before the blades return to their ready poses.
function bladeTrails(c,p,rig,bones,map,team,scale) {
  const {t,wind,active}=p.attack
  const duration=rig.offhand ? .155 : .215
  const start=Math.max(wind-blades[p.attack.name].sweep,t-duration)
  const end=Math.min(t,wind+active)
  if(end<=start) return
  const poses=[]
  for(let j=0;j<=22;j++) {
    const at=mix(start,end,j/22)
    const pose=j===22 && t===end?bones:
      skeleton({...p,attack:{...p.attack,t:at}},rig,0)
    poses.push({pose,age:(t-at)/duration})
  }
  for(const g of [rig.offhand,rig.active]) {
    if(!g) continue
    const edge=[],wash=[],bristles=[],glint=[]
    for(const {pose,age} of poses) {
      const tip=map(gearPoint(g,pose,rig,g.tip))
      const hilt=map(pose[g===rig.offhand?'backArm':'arm'][2])
      const taper=Math.sin(Math.PI*(1-age)*.73)*smooth(edge.length/8)
      edge.push(tip)
      wash.push(lerp(tip,hilt,taper*(rig.offhand ? .44 : .61)))
      bristles.push(lerp(tip,hilt,-.065*taper))
      glint.push(lerp(tip,hilt,.105*taper))
    }
    c.save()
    const opacity=c.globalAlpha*clamp(1-(t-wind-active*.35)/duration)
    c.globalAlpha=opacity*.33
    c.beginPath()
    for(const pt of [...edge,...wash.reverse()]) c.lineTo(...pt)
    c.closePath()
    c.fillStyle=team
    c.fill()
    c.globalAlpha=opacity
    line(c,edge,team,scale*5)
    line(c,glint,'#fffdf7',scale*2.4)
    line(c,bristles.slice(3,-4),team,scale*1.4)
    line(c,bristles.slice(-3),team,scale*1.1)
    for(let j=3;j<18;j+=4) spot(c,lerp(edge[j],bristles[j],2.4),scale*j*.16,scale*j*.12,team)
    c.restore()
  }
}

export function fighter(c,player,rig,i,time,project,scale,progress,start,trail) {
  const p=player, team=colors[i], accent=colors[1-i]
  const bones=skeleton(p,rig,time,i,trail)
  const map=([x,y,z=0])=>project(p.x+x*p.face,p.y+y,z)
  const convert=(pt,origin)=>progress>=1?map(pt):lerp(start(origin),map(pt),progress)
  const skull=convert(bones.head,rig.root.head)
  const thick=scale*12.5
  const hand=map(bones.arm[2])
  const swing=p.attack, a=swing?.name
  const gearEnd=map([bones.arm[2][0]+rig.stats.extent*Math.cos(bones.angle),
    bones.arm[2][1]+rig.stats.extent*Math.sin(bones.angle),34])
  const trace=a==='kick'||a==='dive'?map(bones.leg[2]):a==='cross'?map(bones.backArm[2]):
    (rig.active&&a===rig.stats.weapon)?gearEnd:hand
  c.save()
  const alpha=c.globalAlpha
  const shade=project(p.x,0,0)
  const fade=1+clamp(-p.y/320)
  c.globalAlpha=alpha*progress*.22
  spot(c,shade,111*scale/fade,10*scale/fade,team)
  spot(c,shade,84*scale/fade,5*scale/fade,team)
  if(blades[a]) {
    trail.length=0
    c.globalAlpha=alpha*progress
    bladeTrails(c,p,rig,bones,map,team,scale)
  } else if(swing && swing.t<swing.wind+swing.active+.08 || p.dash) {
    if(!trail.length||trail[0].time!==time) trail.unshift({trace,time})
    trail.length=Math.min(trail.length,9)
    c.globalAlpha=alpha*.4
    ribbon(c,trail.map(t=>t.trace),29*scale,team)
    c.globalAlpha=alpha*.9
    line(c,trail.map(t=>[t.trace[0],t.trace[1]-6*scale]),team,1.6*scale)
  } else trail.length=0
  c.globalAlpha=alpha*progress
  const r=rig.radius
  // A pair of silk tails mark facing direction even on symmetric sketches.
  if(!p.down){
    for(let n=0;n<2;n++) {
      const tail=Array.from({length:15},(_,j)=>{
        const u=j/14
        return convert([bones.head[0]-r*.7-u*(76+24*n+Math.abs(p.speed)*.1),
          bones.head[1]-4+Math.sin(u*7-time*8+n*2)*11*u+(n?19:-9)*u,-9],rig.root.head)
      })
      ribbon(c,tail,9*scale,accent)
    }
  }
  // Missing links are quietly inked in so a single scribble can still play.
  c.globalAlpha=alpha*progress*.6
  for(const key in rig.present) if(!rig.present[key]) {
    if(key==='head') {
      c.beginPath();c.arc(...skull,r*scale,0,TAU);c.strokeStyle=team;c.lineWidth=thick*.62;c.stroke()
    } else line(c,bones[key].map(map),team,thick*.68,false)
  }
  c.globalAlpha=alpha
  const paths=rig.ink.map(stroke=>stroke.bind.map((b,j)=>convert(deform(b,bones),stroke.points[j])))
  for(const path of paths) line(c,path,team,thick)
  // Thin parallel bristles give fast limb motion a dry, rough edge.
  c.globalAlpha=alpha*.55
  for(const path of paths) {
    line(c,path.map(([x,y],j)=>[x+thick*.6+Math.sin(j*.8)*scale,y]),team,1.15*scale)
  }
  c.globalAlpha=alpha*progress
  if(!p.down) {
    const h=bones.head
    const face=(x,y)=>convert([h[0]+x,h[1]+y,3],[rig.root.head[0]+x,rig.root.head[1]+y])
    line(c,[face(-r,-8),face(r,-2)],accent,9*scale)
    line(c,[face(r*.23,3),face(r*.65,8)],team,3.5*scale)
  }
  for(const key of ['arm','backArm']) {
    const pt=convert(bones[key][2],rig.root[key])
    spot(c,pt,10.8*scale,10*scale,team)
  }
  c.globalAlpha=alpha
  for(const g of rig.gear) {
    if(g===rig.active && a==='Scythe') {
      line(c,[hand,map(bones.backArm[2])],team,7.8*scale)
    }
    const path=g.offsets.map((_,j)=>convert(gearPoint(g,bones,rig,j),g.points[j]))
    let offset=0
    for(const part of g.parts) {
      line(c,path.slice(offset,offset+part.points.length),team,7.8*scale)
      offset+=part.points.length
    }
    if(g.kind==='Bow'&&progress===1&&g.parts.length===1) {
      let top=path[0],bottom=path[0]
      for(const p of path) {if(p[1]<top[1]) top=p;if(p[1]>bottom[1]) bottom=p}
      const nock=a==='Bow'?map(bones.backArm[2]):map(bones[bones.pocket||'arm'][2])
      line(c,[top,nock,bottom],team,2.1*scale,false)
      if(a==='Bow' && swing.t<swing.wind) {
        line(c,[nock,[hand[0]+p.face*22*scale,hand[1]]],team,2.8*scale)
      }
    }
  }
  if(p.guard) {
    const origin=map([16,-129,36])
    c.beginPath()
    const offset=p.face===1?0:Math.PI
    c.arc(...origin,79*scale,offset-1.07,offset+1.07)
    c.strokeStyle=p.block?'#f4a128':team;c.lineWidth=scale*(p.block?11:4);c.stroke()
  }
  c.restore()
}

export class Arena {
  constructor(canvas) {
    this.canvas=canvas
    this.c=canvas.getContext('2d')
    this.hud=document.getElementById('hud')
    this.reset()
  }
  reset() {
    this.trails=[[],[]]
    this.drops=[]
    this.spots=[]
    this.bursts=[]
    this.shake=0
    this.zoom=0
    this.flash=0
    this.message=''
    this.note=0
    this.view=0
    this.center=0
    this.lastRound=0
  }
  effects(events) {
    for(const e of events) {
      const impact=e.kind==='hit' || e.kind==='block', dir=e.dir||1
      if(impact) {
        this.shake=e.ko?22:e.strong?14:7
        this.zoom=e.strong?.06:.027
        this.flash=e.ko?.17:e.strong?.07:.03
        this.bursts.push({...e,age:0,spikes:Array.from({length:33},()=>random(.36,1.8))})
        if(e.broken || e.parry || e.combo>1) {
          this.message=e.parry?'Parry!':e.broken?'Guard break!':e.combo+' hits!'
          this.note=.65
          this.attacker=e.parry?1-e.i:e.i
        }
      }
      if(!impact && !['land','dash','fire','jump'].includes(e.kind)) continue
      for(let j=0;j<(impact?58:13);j++) {
        const v=random(.3,1),angle=random(-2.6,.65)
        const color=e.kind==='block'?'#d48a23':colors[impact&&j%4===0?e.i:impact?1-e.i:e.i]
        this.drops.push({x:e.x,y:e.y||-3,vx:impact?Math.cos(angle)*dir*v*780:random(-300,300),
          vy:impact?Math.sin(angle)*v*590:random(-240,-40),r:random(1.2,impact?6:3),
          color,ttl:random(.25,.85),splash:impact})
      }
    }
  }
  paint(s,rigs,me,dt,reduce=false,initial=null) {
    const {canvas,c}=this, dpr=Math.min(2,devicePixelRatio||1)
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h) return
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    }
    c.setTransform(dpr,0,0,dpr,0,0)
    c.clearRect(0,0,w,h)
    const [a,b]=s.players
    const intro=s.phase==='intro' && s.round!==2
    if(s.round!==this.lastRound) {this.reset();this.lastRound=s.round}
    const turn=intro&&!reduce?smooth(s.elapsed/1.28):1
    const enter=intro&&!reduce?ease((s.elapsed-.16)/1.19):1
    const gap=Math.abs(b.x-a.x)
    const aim=(a.x+b.x)*.5
    const factor=reduce?0:1
    // Reserve the measured HUD, including wrapped mobile labels. Anticipate
    // upward velocity so the camera tracks the apex before the head reaches it.
    const rise=Math.max(0,-a.y,-b.y)
    const lift=Math.max(rise,-a.y-a.dy*.07,-b.y-b.dy*.07)
    const base=h*((w<h*.85?.59:.718)+.042*smooth(rise/147))
    const room=base-this.hud.getBoundingClientRect().bottom-Math.max(13,h*.026)
    const scaleLimit=altitude=>Math.max(.2,room/((255+altitude)*1.12))
    const target=Math.min(w/(gap+(w<610?320:505)),h/528,w/(w<610?610:765),scaleLimit(lift))
    const follow=1-Math.exp(-dt*9)
    this.view=this.view?mix(this.view,target,follow):target
    this.center=mix(this.center,aim,follow)
    const scale=Math.min(this.view*(1+this.zoom*factor),scaleLimit(rise))
    const falloff=Math.exp(-dt*13)
    this.shake*=falloff;this.zoom*=falloff;this.flash*=falloff
    this.note-=dt
    const jitter=this.shake*scale*factor
    const offX=w*.5+random(-jitter,jitter), offY=base+random(-jitter,jitter)
    const yaw=factor*(.38*Math.sin(turn*Math.PI)+.06*Math.sin(s.elapsed*.72)*turn)
    const yawC=Math.cos(yaw),yawS=Math.sin(yaw)
    const pitch=mix(Math.PI*.5,.185,turn)
    const cp=Math.cos(pitch),sp=Math.sin(pitch)
    // World-space pinhole camera. Paper and both three-dimensional skeletons
    // share its yaw, pitch, focus and center throughout the fold.
    function project(x,y,z=0) {
      const dx=x-thisX
      const lateral=dx*yawC-z*yawS, depth=dx*yawS+z*yawC
      const perspective=scale*1400/Math.max(190,1400-depth*cp+y*sp)
      return [offX+lateral*perspective,offY+(y*cp+depth*sp)*perspective]
    }
    const thisX=this.center
    c.save()
    c.globalAlpha=turn*.79
    if(ridge.complete&&ridge.naturalWidth) {
      const width=Math.max(w*1.08,h*1.77)
      const height=width/3
      c.globalCompositeOperation='multiply'
      c.drawImage(ridge,(w-width)/2-this.center*.067-yaw*80,base-height*.934,width,height)
      c.globalCompositeOperation='source-over'
    }
    c.globalAlpha=1
    const gridColor=c.createLinearGradient(0,base-Math.min(h*.26,177*scale)*turn,0,base+1)
    gridColor.addColorStop(0,'rgba(60,82,100,'+(.16*(1-turn))+')')
    gridColor.addColorStop(1,'rgba(60,82,100,.2)')
    c.lineWidth=1
    c.beginPath()
    const span=w<h?82:55
    for(let i=-70;i<=70;i++) {
      const x=i*span
      c.moveTo(...project(x,0,-2780));c.lineTo(...project(x,0,1050))
    }
    for(let j=-48;j<20;j++) {
      const z=j*span
      c.moveTo(...project(-3000,0,z));c.lineTo(...project(3000,0,z))
    }
    c.strokeStyle=gridColor;c.stroke()
    c.globalAlpha=turn
    for(const m of this.spots) {
      spot(c,project(m.x,0,m.z),m.r*scale*2,m.r*scale*.46,m.color)
    }
    c.restore()
    // Keep the artist's point locations unchanged on the first frame.
    const from=(pt,i)=>{
      const rig=rigs[i],p=s.players[i]
      if(i===me && initial) {
        const anchor=rig.toLocal([0,0])
        return [initial.x+(pt[0]-anchor[0])/rig.scale*initial.width/600,
          initial.y+(pt[1]-anchor[1])/rig.scale*initial.width/600]
      }
      return [w*.5+(p.x+pt[0]*p.face)*scale,base+pt[1]*scale]
    }
    for(const i of [1-me,me]) {
      const p=s.players[i]
      c.globalAlpha=i===me?1:smooth((enter-.25)/.7)
      fighter(c,p,rigs[i],i,s.elapsed,project,scale,enter,pt=>from(pt,i),this.trails[i])
    }
    c.globalAlpha=1
    for(const shot of s.shots) {
      const sign=Math.sign(shot.v)
      const tip=project(shot.x,shot.y)
      line(c,[tip,project(shot.x-sign*(shot.name==='Bow'?76:38),shot.y)],colors[shot.owner],4*scale)
      if(shot.name==='Bow') line(c,[project(shot.x-sign*11,shot.y-7),tip,
        project(shot.x-sign*11,shot.y+7)],colors[shot.owner],4*scale,false)
    }
    this.bursts=this.bursts.filter(b=>{
      b.age+=dt*(s.freeze>0?.48:1)
      if(b.age>.24) return false
      const u=b.age/.24
      const xy=project(b.x,b.y)
      const size=scale*(b.ko?105:b.strong?74:48)
      const color=b.kind==='block'?'#d2941f':colors[1-b.i]
      c.save()
      c.globalAlpha=(1-u)**1.6
      splatter(c,xy,size*(.8+u),color,b.spikes)
      splatter(c,xy,size*.48,'#fffdf7',b.spikes)
      c.beginPath()
      c.arc(...xy,size*(.48+ease(u)*.81),0,TAU)
      c.lineWidth=(1-u)*5*scale;c.strokeStyle=color;c.stroke()
      c.restore()
      return true
    })
    this.drops=this.drops.filter(d=>{
      const t=s.freeze>0?dt*.17:dt
      d.x+=d.vx*t;d.y+=d.vy*t;d.vy+=1220*t
      d.ttl-=t
      if(d.y>=0) {
        this.spots.push({x:d.x,z:random(-42,52),r:d.r,color:d.color})
        if(this.spots.length>130) this.spots.shift()
        return false
      }
      if(d.ttl<=0) return false
      const r=d.r*scale*clamp(d.ttl*7)
      const head=project(d.x,d.y)
      const speed=Math.hypot(d.vx,d.vy)
      if(d.splash&&r>2&&speed>400) {
        line(c,[head,project(d.x-d.vx*.026,d.y-d.vy*.026)],d.color,r*.62)
      }
      spot(c,head,r*(1+Math.abs(d.vx)/670),r,d.color,Math.atan2(d.vy,d.vx))
      return true
    })
    if(!reduce && this.flash>.01) {
      c.fillStyle='rgba(245,67,43,'+this.flash+')'
      c.fillRect(0,0,w,h)
    }
    const label=(text,x,y,size,color,angle=-.04)=>{
      c.save()
      c.translate(x,y);c.rotate(angle)
      c.textAlign='center';c.textBaseline='middle'
      c.font='italic 800 '+size+'px Barlow'
      c.lineWidth=size*.105;c.strokeStyle='#fffef9'
      c.strokeText(text,0,0);c.fillStyle=color;c.fillText(text,0,0)
      c.restore()
    }
    if(this.note>0) label(this.message.toUpperCase(),this.attacker?w*.78:w*.22,
      h*.31-this.note*16,clamp(w*.034,22,52),colors[this.attacker])
    let word=''
    if(s.phase==='intro'&&s.delay<1.45) word=s.round===3?'FINAL ROUND':'ROUND '+s.round
    if(s.phase==='live'&&s.time>59.55) word='FIGHT!'
    if(s.phase==='ko') word=s.time<=0&&!s.overtime?'TIME!':'K.O.'
    if(word) label(word,w*.5,h*.37,Math.min(w*.105,h*.16),
      s.phase==='intro'?colors[0]:colors[1])
  }
}

