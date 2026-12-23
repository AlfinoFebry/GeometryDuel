// Shared by the drawing board, renderer and match server. Coordinates are in paper units.
export const W = 600, H = 450
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const mix = (a,b,t) => a + (b-a)*t
export const lerp = (a,b,t) => [mix(a[0],b[0],t),mix(a[1],b[1],t)]
export const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1])
export const weapons = ['Fists','Club','Spear','Greatsword','Bow','Pistol','Shield','Armor','Scythe']
export const types = ['Auto','Body','Gear',...weapons.slice(1)]
export const hpBase = 80

function bounds(points) {
  let l = Infinity, r = -l, t = l, b = -l
  for (const [x,y] of points) {
    l = Math.min(l,x); r = Math.max(r,x); t = Math.min(t,y); b = Math.max(b,y)
  }
  return {l,r,t,b,w:r-l,h:b-t,c:[(r+l)/2,(b+t)/2],size:Math.hypot(r-l,b-t)}
}

export function length(points) {
  let d = 0
  for(let i=1;i<points.length;i++) d += dist(points[i],points[i-1])
  return d
}

// Even spacing keeps a slow pointer from outweighing a fast one.
export function sample(points, step=3, limit=240) {
  if (points.length<2) return points
  const size = length(points)
  if (size < 0.1) return points.slice(0,1)
  const count = clamp(Math.ceil(size/step),1,limit-1)
  const out = [points[0]]
  let d = 0
  for(let i=1;i<points.length && out.length<count;i++) {
    const seg = dist(points[i],points[i-1])
    if (seg>0) while (out.length<count && size*out.length/count<=d+seg) {
      out.push(lerp(points[i-1],points[i],(size*out.length/count-d)/seg))
    }
    d += seg
  }
  out.push(points.at(-1))
  return out
}

export function cleanDrawing(entries,limit=6,bonus=false) {
  if (!Array.isArray(entries)) return []
  const good = []
  for(const e of entries.slice(0,limit)) {
    if (!Array.isArray(e?.points)) continue
    const pts = e.points.slice(0,300).filter(p=>Array.isArray(p) &&
      Number.isFinite(p[0]) && Number.isFinite(p[1])).map(([x,y])=>[clamp(x,0,W),clamp(y,0,H)])
    if (length(pts)<4) continue
    good.push({points:sample(pts),type:bonus && !weapons.slice(1).includes(e.type) ?
      'Gear' : types.includes(e.type) ? e.type : 'Auto'})
  }
  return good
}

export const circle = (x,y,r) => Array.from({length:49},(_,i)=>
  [x+r*Math.cos(i*Math.PI/24),y+r*Math.sin(i*Math.PI/24)])

// These are real single-stroke inputs in the same 600 × 450 drawing space.
export const gearExamples = [
  ['Club','A long line swings like a club.',[[400,217],[483,116]]],
  ['Spear','A pointed tip gives you a long thrust.',[[400,217],[480,107],[453,121],[480,107],[477,137]]],
  ['Greatsword','A wide blade swings slowly and hits hard.',[[400,217],[400,192],[389,192],[389,95],[400,76],[411,95],[411,192],[400,192]]],
  ['Scythe','Draw a long shaft, then hook the blade down for a sweeping cut.',[[400,217],[400,85],[433,80],[466,87],[492,104],[510,138],[482,116],[453,107],[400,108]]],
  ['Pistol','Draw an L-shaped grip and barrel.',[[400,235],[400,177],[499,177],[499,197],[422,197],[420,235],[400,235]]],
  ['Bow','Draw a curved bow with a straight string.',[[399,148],[426,166],[437,190],[439,212],[434,238],[422,260],[399,276],[399,148]]],
  ['Shield','A loop by a hand makes blocking stronger.',circle(403,216,49)],
  ['Armor','A chest plate adds 12 HP once.',[[256,166],[271,218],[300,237],[341,212],[346,164],[301,182],[256,166]]]
]
// A pair is derived from two real sword strokes, never a single stroke tag.
const sword=gearExamples.find(([name])=>name==='Greatsword')[2]
export const dualExample=[sword,sword.map(([x,y])=>[W-x,y])]

export function template() {
  return cleanDrawing([circle(300,88,38),[[300,126],[300,185],[300,248]],
    [[200,217],[247,180],[300,157],[352,180],[400,217]],
    [[231,388],[270,299],[300,248],[340,302],[368,388]]].map(points=>({points})))
}
export function rival(bonus=false) {
  const base = template()
  base.forEach(({points},i)=>points.forEach((p,j)=>{
    p[0]+=Math.sin(j*.22+i)*2.4 + (248-p[1])*.06
    p[1]+=Math.cos(j*.35)*1.6
  }))
  return bonus ? [...base,...cleanDrawing([{type:'Spear',points:[[370,260],[470,113],[452,122],[480,97],[467,136],[470,113]]},
    {type:'Armor',points:[[266,163],[272,216],[304,242],[340,217],[342,165],[304,185],[266,163]]}])] : base
}

function projection(p,a,b) {
  const x=b[0]-a[0], y=b[1]-a[1], s=Math.hypot(x,y)
  if(s<.001) return {t:0,h:0,d:dist(p,a)}
  const t=((p[0]-a[0])*x+(p[1]-a[1])*y)/(s*s)
  const h=((p[1]-a[1])*x-(p[0]-a[0])*y)/s
  return {t,h,d:Math.hypot(h,(clamp(t)-t)*s)}
}

function bestOf(list,score) {
  let best=null, high=-Infinity
  for(const item of list) {
    const n=score(item)
    if(n>high){best=item; high=n}
  }
  return best
}

function findHead(paths,box) {
  // Test both ends so a continuous head-to-spine stroke works in either order.
  let best, high=.12
  paths.forEach(({points},index)=>{
    for(const reverse of [false,true]) {
      const p=reverse ? [...points].reverse() : points
      for(let i=8;i<p.length;i++) {
        const b=bounds(p.slice(0,i+1)), r=(b.w+b.h)/4
        if (r<4 || b.c[1]>box.t+box.h*.59 || b.h>box.h*.65 && paths.length>1) continue
        const closure=clamp(1-dist(p[0],p[i])/(r*1.15))
        const round=Math.min(b.w,b.h)/Math.max(b.w,b.h)
        const size=clamp(r*12/(box.h||1))
        const height=1-(b.t-box.t)/(box.h||1)
        let score=closure*round*height**2*size + (i===p.length-1?.04:0)
        if(score*1.55<=high) continue
        // A small head next to a high, round shield can lose on shape
        // alone. Prefer a loop with a continuing line under its center.
        const support=paths.some((line,j)=>j!==index&&line.points.some(([x,y])=>
          y>b.b+r*.33 && y<b.b+r*1.7 && Math.abs(x-b.c[0])<r*.43))
        if(support) score*=1.55
        if(score>high) {
          best={index,reverse,i,c:b.c,r,quality:clamp(closure*.55+round*.45)}
          high=score
        }
      }
    }
  })
  return best
}

const isBody = e=>e.type==='Body'||e.type==='Auto'
const limbKeys=['backArm','arm','backLeg','leg']

// Fit the trunk before searching quadrants for the tips. A spine may lean
// and can be drawn before, after, or continuously with the head. When there
// is no separate trunk the caller falls back to the normalized body axis.
function fitTrunk(lines,neck) {
  const choices=[]
  for(const {points} of lines) {
    let top=points[0],bottom=points.at(-1)
    if(top[1]>bottom[1]) [top,bottom]=[bottom,top]
    const height=bottom[1]-top[1],width=bounds(points).w
    if(height<39 || bottom[1]<-141 || bottom[1]>-49 ||
        dist(top,neck)>32 || width>height*.67 || length(points)>height*1.58) continue
    const cost=dist(top,neck)+.28*dist(bottom,[0,-97])+.16*width
    choices.push({points,bottom,cost})
  }
  const trunk=bestOf(choices,c=>-c.cost)
  if(!trunk) return null
  const hip=trunk.bottom
  let best=Infinity,shoulder
  const ideal=neck[1]+(hip[1]-neck[1])*.3
  for(const {points} of lines) {
    if(points===trunk.points||bounds(points).w<23) continue
    for(const pt of points) {
      if(pt[1]>hip[1]-19 || pt[1]<neck[1]-9 || Math.abs(pt[0])>45) continue
      const joint=bestOf(trunk.points,q=>-dist(pt,q))
      const gap=dist(pt,joint)
      const cost=gap+Math.abs(ideal-joint[1])*.09
      if(gap<14 && cost<best){best=cost;shoulder=joint}
    }
  }
  shoulder??=bestOf(trunk.points,p=>-Math.abs(p[1]-ideal))
  return {shoulder,hip,trunk:trunk.points}
}

function bodyModel(entries) {
  const paths=entries.filter(isBody)
  if (!paths.length) return null
  const raw=paths.flatMap(e=>e.points), box=bounds(raw)
  const head=findHead(paths,box)
  const top=head ? head.c[1]-head.r : box.t-Math.max(15,box.h*.25)
  const center=head?.c[0] ?? box.c[0]
  // Exclude the ends of long weapons from the estimate of standing height.
  const radius=head?.r || Math.max(10,box.h/7)
  const lower=raw.filter(p=>Math.abs(p[0]-center)<radius*3)
  const footY=lower.length?bounds(lower).b:box.b
  const height=clamp(footY-top,radius*6.6,radius*14)
  const scale=236/height
  const toLocal=([x,y])=>[(x-center)*scale,(y-top)*scale-236]
  const localHead=head?toLocal(head.c):[0,-210]
  const parts=[],equipment=[]
  for(const entry of entries) {
    let path=entry.points
    const index=entries.indexOf(entry)
    if(head && entry===paths[head.index]) {
      if(head.reverse) path=[...path].reverse()
      const n=path.length-head.i<5?path.length:head.i+1
      parts.push({index,head:true,points:path.slice(0,n).map(toLocal)})
      path=path.slice(n-1)
      if(path.length<3) continue
    }
    const pts=path.map(toLocal)
    const touchesHub = pts.some(([x,y])=>Math.abs(x)<29 && y>=-196 && y<=-72)
    const onFace = pts.every(p=>dist(p,localHead)<radius*scale*1.55)
    const explicit=entry.type!=='Auto'
    const b=bounds(pts)
    // Do not turn a shield into an arm just because the rim crosses the
    // torso. The same applies to a closed pistol or blade next to the fist.
    const handLoop=dist(pts[0],pts.at(-1))<b.size*.24 && b.size>24 &&
      Math.abs(b.c[0])>24 && paths.some(other=>other!==entry &&
        [other.points[0],other.points.at(-1)].some(p=>dist(toLocal(p),b.c)<b.size*.26))
    const chestPlate=b.w>26 && b.w<99 && b.h>24 && b.h<108 &&
      dist(b.c,[0,-132])<30 && length(pts)>b.size*1.6
    const gear = explicit ? entry.type!=='Body' : !onFace && (!touchesHub || chestPlate || handLoop)
    if(gear) equipment.push({index,type:entry.type,points:pts,handLoop})
    else parts.push({index,head:onFace,points:pts})
  }
  const lines=parts.filter(x=>!x.head)
  const body=lines.flatMap(e=>e.points)
  const neck=[localHead[0],localHead[1]+radius*scale*.88]
  const fit=fitTrunk(lines,neck)
  const near=(goal,rad)=>bestOf(body.filter(p=>dist(p,goal)<rad),p=>-dist(p,goal))||goal
  const shoulder=fit?.shoulder || near([0,-162],35)
  const hip=fit?.hip || near([shoulder[0],-97],35)
  const root={shoulder,hip,head:localHead,neck}
  const bones={spine:[shoulder,hip],neck:[root.neck,shoulder]}
  const present={}
  for(const [i,key] of limbKeys.entries()) {
    const leg=i>1, side=i%2?1:-1, origin=leg?hip:shoulder
    const pool=body.filter(p=> (p[0]-origin[0])*side>(leg?6:18) &&
      (leg?p[1]>hip[1]+29 : p[1]<hip[1]+8 && p[1]>-224 &&
        (p[1]<hip[1]-17 || Math.abs(p[0]-hip[0])>36)))
    // Prefer the pen endpoints of a stroke branching at this joint. An
    // elbow or a knee may lie further from the torso than a hand or foot.
    const tips=fit?lines.filter(e=>e.points!==fit.trunk&&
      e.points.some(p=>dist(p,origin)<15)).flatMap(e=>[e.points[0],e.points.at(-1)])
      .filter(p=>(p[0]-origin[0])*side>(leg?6:15) &&
        (leg?p[1]>hip[1]+30:p[1]<hip[1]+37)): []
    const tip=bestOf(tips.length?tips:pool,p=>dist(p,origin) - Math.max(0,dist(p,origin)-(leg?145:105))*1.4)
    present[key]=!!tip && dist(tip,origin)>(leg?50:34)
    root[key]=tip || [origin[0]+side*(leg?48:70),leg?0:-118]
    bones[key]=[origin,root[key]]
  }
  present.spine=body.some(p=>dist(p,lerp(shoulder,hip,.5))<18)
  present.neck=body.some(p=>dist(p,root.neck)<22)
  present.head=!!head
  // Bind each point to its nearest bone. Blend two along junctions to keep a
  // continuous stroke continuous when it crosses two limbs.
  function bind(p,isHead) {
    if(isHead) return [{key:'head',x:p[0]-localHead[0],y:p[1]-localHead[1],weight:1}]
    const candidates=Object.entries(bones).map(([key,[a,b]])=>({key,...projection(p,a,b)}))
      .filter(v=>present[v.key] || v.key==='spine' || v.key==='neck')
      .sort((a,b)=>a.d-b.d)
    const [a,b]=candidates
    const w=clamp((9+a.d-b.d)/18,0,.5)
    a.weight=1-w
    if(w===0) return [a]
    b.weight=w
    return [a,b]
  }
  const ink=parts.map(e=>({...e,bind:e.points.map(p=>bind(p,e.head))}))
  const connect=[root.neck,hip,shoulder].map(a=>
    clamp(1-Math.min(50,...body.map(p=>dist(p,a)))/28))
  const completeness=limbKeys.reduce((n,k)=>n+Number(present[k]),0)/4
  const symmetry=([a,b],origin)=>Math.min(dist(root[a],origin),dist(root[b],origin))/
    Math.max(1,dist(root[a],origin),dist(root[b],origin))
  const balance=(symmetry(limbKeys.slice(0,2),shoulder)+symmetry(limbKeys.slice(2),hip))/2
  const scores={
    head:Math.round(9*(head?.quality||0)),
    body:Math.round(9*(present.spine?.55:0)+4*connect.reduce((a,b)=>a+b,0)/3),
    limbs:Math.round(16*completeness),
    balance:Math.round(6*balance*completeness)
  }
  return {root,present,radius:clamp(radius*scale,13,44),ink,equipment,scores,scale,toLocal}
}

function vertices(points,tolerance) {
  const start=points[0],end=points.at(-1)
  const far=bestOf(points.slice(1,-1),p=>projection(p,start,end).d)
  if (!far || projection(far,start,end).d<tolerance) return [start,end]
  const i=points.indexOf(far)
  if(i<=0) return [start,end]
  return [...vertices(points.slice(0,i+1),tolerance).slice(0,-1),...vertices(points.slice(i),tolerance)]
}

// Measure the bend relative to the shaft so either hand and tilted hooks work.
function hookedBlade(base,joint,blade) {
  const shaft=dist(base,joint)
  if(shaft<25) return false
  const tip=bestOf(blade,p=>Math.abs(projection(p,base,joint).h))
  const {h,t}=projection(tip,base,joint)
  const width=Math.abs(h)/shaft
  if(width<.38 || width>1.35 || t<.2 || t>.94) return false
  return blade.some(p=>{
    const q=projection(p,base,joint)
    return q.h/h>.23 && q.h/h<.85 && q.t>t+.12 && q.t>.84
  })
}

// A deliberately small geometric vocabulary. Ambiguous items can be reassigned.
export function classify(points) {
  if(points.length<2) return 'Club'
  const b=bounds(points)
  const start=points[0],end=points.at(-1), span=b.size||1
  const straight=dist(start,end)/Math.max(1,length(points))
  if(straight>.965) return 'Club'
  // Measure width along the major axis, relative to the farthest point pair.
  const a=bestOf(points,p=>dist(p,start)), z=bestOf(points,p=>dist(p,a))
  const along=points.map(p=>projection(p,a,z))
  const width=Math.max(...along.map(p=>Math.abs(p.h)))/span
  const closed=dist(start,end)<span*.23
  const aspect=Math.min(b.h,b.w)/Math.max(b.h,b.w,1)
  if(!closed && width>.22) {
    const corners=vertices(points,span*.055)
    for(const path of [corners,corners.slice().reverse()]) {
      if(dist(path[0],path[1])>span*.5 && hookedBlade(path[0],path[1],points)) return 'Scythe'
    }
  }
  if(closed) {
    // A pistol silhouette typically has a deep inside corner where the
    // barrel meets the grip. A round shield has no such concavity.
    const corners=vertices(points,span*.085)
    let pos=0,neg=0
    for(let i=1;i<corners.length-1;i++) {
      const [l,u,r]=corners.slice(i-1,i+2)
      const area=(u[0]-l[0])*(r[1]-u[1])-(u[1]-l[1])*(r[0]-u[0])
      if(area>span*span*.035) pos++
      if(area< -span*span*.035) neg++
    }
    if(width>.26 && pos && neg && corners.length>=6) return 'Pistol'
    if(aspect>.52 && width>.32) return 'Shield'
  }
  const middle=Math.max(0,...along.filter(v=>v.t>.26&&v.t<.74).map(v=>Math.abs(v.h)))/span
  // Small sideways jitter on a long line isn't an arrowhead. A genuine
  // narrow tip still doubles back on itself and adds substantial path length.
  if(width<.045 || width<.08 && straight>.84) return 'Club'
  if(width<.28 && middle<width*.52) return 'Spear'
  if(closed && (width<.18 || aspect<.19) || width<.19 && straight<.68) return 'Greatsword'
  if(closed && width<=.45) return 'Bow'
  const k=bestOf(points,p=>projection(p,start,end).d)
  const leg1=dist(start,k),leg2=dist(end,k)
  const angle=Math.abs(leg1**2+leg2**2-dist(start,end)**2)/(2*leg1*leg2||1)
  if(angle<.55 && (leg1+leg2)/Math.max(1,length(points))>.93 && width>.22) return 'Pistol'
  if(straight>.56 && width>.11 && middle>width*.82) return 'Bow'
  return span>76 ? 'Club' : 'Shield'
}

function groupGear(equipment,root) {
  const groups=[]
  for(const e of equipment) {
    const b=bounds(e.points)
    const inferred=e.type==='Gear'||e.type==='Auto'
    let kind=inferred ? !e.handLoop && dist(b.c,lerp(root.shoulder,root.hip,.4))<37 ? 'Armor' :
      classify(e.points) : e.type
    if(inferred && kind==='Spear') {
      // A crossguard near the wrist is a sword. A flared tip at the
      // opposite end is a spearhead, even if the pen started at the tip.
      const grip=bestOf(e.points,p=>-Math.min(dist(p,root.arm),dist(p,root.backArm)))
      const tip=bestOf(e.points,p=>dist(p,grip))
      const guard=e.points.map(p=>projection(p,grip,tip)).filter(v=>v.t<.34)
      const min=dist(grip,tip)*.06
      if(guard.some(v=>v.h>min) && guard.some(v=>v.h< -min)) kind='Greatsword'
    }
    const prev=groups.at(-1)
    // A second stroke can be the string, blade guard, grip or tip. Keep
    // separate polylines so the pen-up never draws a connecting line.
    let merged=false
    if(prev && prev.parts.length===1 && !['Armor','Shield'].includes(prev.kind) &&
        (inferred||prev.inferred||prev.kind===kind) && kind!=='Armor' && kind!=='Shield') {
      const prevPoints=prev.parts[0].points
      const [main,detail]=bounds(prevPoints).size>b.size?[prevPoints,e.points]:[e.points,prevPoints]
      const anchor=bestOf(main,p=>-Math.min(dist(p,root.arm),dist(p,root.backArm)))
      const tip=bestOf(main,p=>dist(p,anchor))
      const ratio=bounds(detail).size/Math.max(1,bounds(main).size)
      const t=projection(bounds(detail).c,anchor,tip).t
      const adjacent=detail.some(a=>main.some(b=>dist(a,b)<11))
      const hook=adjacent && t>.64 && (main===prevPoints?prev.kind:kind)==='Club' && hookedBlade(anchor,tip,detail)
      if(adjacent && (hook||ratio<.67||prev.kind==='Bow'||kind==='Bow')) {
        const mainKind=main===prevPoints?prev.kind:kind
        let composite=mainKind
        if(!inferred) composite=kind
        else if(!prev.inferred) composite=prev.kind
        else if(hook) composite='Scythe'
        else if(prev.kind==='Bow'||kind==='Bow') composite='Bow'
        else if(mainKind==='Club') {
          const joint=projection(bounds(detail).c,anchor,tip)
          composite=t>.64?'Spear':t<.3&&Math.abs(joint.h)>bounds(detail).size*.27?'Pistol':'Greatsword'
        }
        prev.kind=composite
        prev.parts.push(e)
        merged=true
      }
    }
    if(!merged) groups.push({kind,inferred,parts:[e]})
  }
  return groups
}

function fitGear(group,root) {
  const {parts,kind}=group
  const points=parts.flatMap(p=>p.points)
  const b=bounds(points)
  const chest=lerp(root.shoulder,root.hip,.4)
  const anchor=kind==='Armor' ? chest : kind==='Shield'||kind==='Bow' ? b.c :
    bestOf(points,p=>-Math.min(dist(p,root.backArm),dist(p,root.arm)))
  let tip=bestOf(points,p=>dist(p,anchor))
  let shaft
  if(kind==='Scythe') {
    // The cutting point can be closer to the hand than the top of the shaft.
    const shaftPath=bestOf(parts,part=>-Math.min(...part.points.map(p=>dist(p,anchor))))
    const corners=vertices(shaftPath.points,b.size*.055)
    if(dist(corners.at(-1),anchor)<dist(corners[0],anchor)) corners.reverse()
    shaft=corners[1]
    const blade=bestOf(points,p=>Math.abs(projection(p,anchor,shaft).h))
    if(dist(blade,anchor)>dist(tip,anchor)*.55) tip=blade
  }
  let angle=kind==='Shield'||kind==='Armor'?0:kind==='Bow'?(b.w>b.h?Math.PI*.5:0):Math.atan2(tip[1]-anchor[1],tip[0]-anchor[0])
  if(kind==='Pistol') {
    const corners=vertices(points,b.size*.07)
    const segments=corners.slice(1).map((p,i)=>[corners[i],p])
    const axis=bestOf(segments,([a,b])=>dist(a,b))
    if(axis){
      const [a,b]=dist(axis[0],anchor)<dist(axis[1],anchor)?axis:axis.reverse()
      angle=Math.atan2(b[1]-a[1],b[0]-a[0])
    }
  }
  const extent=dist(tip,anchor)||1
  const scale=kind==='Armor'?Math.min(1,97/extent):clamp(extent,
    kind==='Shield'?23:38,kind==='Pistol'?68:kind==='Bow'||kind==='Shield'?78:143)/extent
  const offsets=points.map(p=>{
    const x=p[0]-anchor[0], y=p[1]-anchor[1]
    return [(x*Math.cos(angle)+y*Math.sin(angle))*scale,(y*Math.cos(angle)-x*Math.sin(angle))*scale]
  })
  const hand=dist(anchor,root.arm)<dist(anchor,root.backArm)?'arm':'backArm'
  return {index:parts[0].index,parts,points,kind,offsets,extent:extent*scale,
    shaftAngle:shaft?Math.atan2(shaft[1]-anchor[1],shaft[0]-anchor[0])-angle:0,
    tip:points.indexOf(tip),hand:dist(anchor,root[hand])<40?hand:null}
}

export function rig(entries) {
  const model=bodyModel(entries)
  // A gear-only submission still gets a playable body. No points for a template.
  const base=model || bodyModel(template())
  if (!model) {
    base.ink=[]
    base.equipment=entries.map((e,index)=>({index,type:e.type,points:e.points.map(base.toLocal)}))
    for(const k in base.present) base.present[k]=false
    for(const k in base.scores) base.scores[k]=0
  }
  const gear=groupGear(base.equipment,base.root).map(g=>fitGear(g,base.root))
  let active=gear.findLast(g=>g.kind!=='Armor' && g.kind!=='Shield') || gear.findLast(g=>g.kind==='Shield')
  let offhand
  if(active?.kind==='Greatsword' && active.hand && base.present.arm && base.present.backArm) {
    const other=gear.findLast(g=>g.kind==='Greatsword' && g.hand && g.hand!==active.hand)
    if(other) {
      offhand=active.hand==='backArm'?active:other
      if(active===offhand) active=other
    }
  }
  const shield=gear.some(g=>g.kind==='Shield')
  const armor=gear.some(g=>g.kind==='Armor')
  const weapon=offhand?'Dual swords':active?.kind||'Fists'
  const score=Object.values(base.scores).reduce((a,b)=>a+b,0)
  const hp=hpBase+score+(armor?12:0)
  const extent=Math.max(active?.extent||0,offhand?.extent||0)
  return {...base,gear,active,offhand,stats:{hp,score,weapon,shield,armor,extent}}
}

