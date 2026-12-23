import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,circle,rig,template,rival,cleanDrawing,dist,weapons,gearExamples,dualExample} from '../public/ink.js'
import {deform,skeleton,gearPoint} from '../public/motion.js'
import {createFight,keys,tick,reach} from '../public/combat.js'

const body=template(), healthy=rig(body).stats
const draw=(...paths)=>cleanDrawing(paths.map(points=>({points})))
const gear=(type,points=[[400,218],[495,150]])=>cleanDrawing([{points,type}])
const equipped=(weapon)=>rig([...body,...gear(weapon)]).stats
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const run=(s,n,a=0,b=0)=>{for(let i=0;i<n;i++) tick(s,[a,b])}
const fight=(a=healthy,b=healthy,gap=118)=>{
  const s=createFight([a,b])
  s.phase='live'
  s.players[0].x=-gap/2
  s.players[1].x=gap/2
  return s
}

test('resampling respects endpoints and caps work per pen lift',()=>{
  const p=sample([[60,77],[100,200],[500,60]],.1)
  assert.deepEqual(p[0],[60,77])
  assert.deepEqual(p.at(-1),[500,60])
  assert.equal(p.length,240)
  const entries=range(10,i=>({points:[[i,i],[null,5],['x',2],[900,600]],type:'junk'}))
  const valid=cleanDrawing(entries)
  assert.equal(valid.length,6)
  assert.deepEqual(valid[0].points.at(-1),[600,450])
  assert.equal(valid[0].type,'Auto')
  assert.equal(cleanDrawing(entries,3,true).length,3)
  assert.equal(cleanDrawing(entries,3,true)[0].type,'Gear')
  assert.deepEqual(cleanDrawing(['x',{},null,{points:[[0,0],[0,0]]}]),[])
})

test('four-stroke body, separate limbs, reversed stroke order and leaning body all bind',()=>{
  const four=rig(body)
  assert.equal(four.stats.hp,120)
  assert.equal(rig([]).stats.hp,80)
  assert.ok(rig(body.slice(0,2)).stats.hp<four.stats.hp)
  const six=draw(circle(300,87,38),[[300,125],[300,249]],
    [[300,157],[200,221]],[[300,157],[401,214]],
    [[300,249],[232,386]],[[300,249],[372,386]])
  for(const drawing of [body,six,[...six].reverse(),rival(),body.map(e=>({points:[...e.points].reverse(),type:e.type}))]){
    const model=rig(drawing)
    assert.ok(Object.values(model.present).every(Boolean))
    assert.equal(model.gear.length,0)
    assert.ok(model.stats.hp>=115)
    assert.ok(model.root.backArm[0]<-50)
    assert.ok(model.root.leg[1]>-12)
  }
})

test('single pen lift can include the head and spine',()=>{
  const loop=circle(300,88,38)
  const split=[...loop.slice(12),...loop.slice(1,13),[300,248]]
  const r=rig([...draw(split),...body.slice(2)])
  assert.ok(r.present.head&&r.present.spine)
  assert.equal(r.stats.weapon,'Fists')
})

test('canonical gear geometry and manual override',()=>{
  const shapes={
    Club:[[400,217],[528,139]],
    Shield:circle(408,213,43),
    Pistol:[[400,230],[400,205],[460,205],[460,217],[411,217],[411,230],[400,230]],
    Greatsword:[[390,217],[410,217],[410,97],[400,77],[390,97],[390,217]],
    Bow:[[400,260],[428,236],[435,206],[426,172],[400,150],[400,260]],
    Spear:[[400,217],[400,97],[406,112],[394,112],[400,97]]
  }
  for(const [name,path] of Object.entries(shapes)){
    const r=rig([...body,...draw(path)])
    assert.equal(r.stats.weapon,name,name)
    assert.equal(r.stats.hp,120)
    assert.equal(r.active.points.length,draw(path)[0].points.length)
    assert.ok(r.stats.extent<=143.001)
  }
  const armor=rig([...body,...draw([[250,160],[250,210],[300,240],[348,215],[348,165],[300,180],[250,160]])])
  assert.equal(armor.stats.hp,132)
  assert.equal(armor.stats.armor,true)
  for(const name of weapons.slice(1)) {
    if(name!=='Armor') assert.equal(equipped(name).weapon,name)
  }
  assert.equal(rig([...body,...gear('Armor'),...gear('Armor')]).stats.hp,132)
})

test('two-part gear shares a grip without a phantom line between paths',()=>{
  const main=[[400,217],[400,66]]
  for(const [name,aux] of [['Greatsword',[[375,188],[425,188]]],['Spear',[[383,93],[400,66],[421,91]]]]){
    const r=rig([...body,...draw(main,aux)])
    assert.equal(r.stats.weapon,name)
    assert.equal(r.gear.length,1)
    assert.equal(r.gear[0].parts.length,2)
    const bones=skeleton(fight(r.stats).players[0],r,0)
    assert.ok(dist(gearPoint(r.active,bones,r,0),bones.arm[2])<2)
  }
})

test('the gear guide works as drawn with either pen direction',()=>{
  for(const [name,,points] of gearExamples){
    for(const pts of [points,[...points].reverse()]) {
      const model=rig([...body,...draw(pts)])
      assert.equal(model.gear[0]?.kind,name,name)
    }
  }
})

test('unusual input keeps finite geometry and a bounded health pool',()=>{
  let seed=52
  const rand=()=>((seed=Math.imul(48271,seed)>>>0)/4294967296)
  for(let n=0;n<100;n++){
    const paths=range(1+n%6,()=>range(2+n%9,()=>[rand()*600,rand()*450]))
    const model=rig(draw(...paths))
    assert.ok(model.stats.hp>=80&&model.stats.hp<=132)
    const s=fight(model.stats)
    const bones=skeleton(s.players[0],model,1)
    for(const stroke of model.ink){
      assert.ok(stroke.bind.every(v=>deform(v,bones).every(Number.isFinite)))
    }
    for(const g of model.gear) assert.ok(g.points.every((_,i)=>gearPoint(g,bones,model,i).every(Number.isFinite)))
  }
})

test('light chains, powered strikes, guard and parry have distinct outcomes',()=>{
  const s=fight()
  run(s,89,keys.punch)
  assert.deepEqual(s.events.filter(e=>e.kind==='swing').slice(0,3).map(e=>e.name),['jab','cross','uppercut'])
  assert.ok(s.players[1].hp<120)
  const guarded=fight()
  run(guarded,25,keys.heavy,keys.guard)
  assert.ok(guarded.players[1].hp>=118)
  assert.ok(guarded.players[1].poise<100)
  const parried=fight()
  run(parried,4,keys.punch)
  run(parried,6,0,keys.guard)
  assert.ok(parried.players[0].stun>0)
  assert.equal(parried.players[1].hp,120)
  assert.ok(parried.events.some(e=>e.parry))
})

test('motion, jump, dash and directional travel respond to inputs',()=>{
  const s=fight(healthy,healthy,500)
  run(s,5,keys.jump|keys.right)
  assert.ok(s.players[0].y<-20&&s.players[0].x>-250)
  run(s,60)
  assert.equal(s.players[0].y,0)
  run(s,4,keys.dash)
  assert.ok(s.players[0].dash>0)
  run(s,120,keys.punch|keys.right)
  assert.ok(s.players[1].hp<120)
})

test('each item launches a valid animated attack, with range and projectiles',()=>{
  for(const gearName of weapons.slice(1)) {
    const model=rig([...body,...gear(gearName)])
    const s=fight(model.stats,healthy,Math.min(400,reach(model.stats)-22))
    run(s,1,keys.heavy)
    assert.equal(s.players[0].attack.name,gearName==='Armor'?'kick':gearName)
    for(let t=0;t<64;t++) {
      tick(s,[0,0])
      const pose=skeleton(s.players[0],model,s.elapsed)
      assert.ok(pose.arm.flat().every(Number.isFinite))
    }
    assert.ok(s.players[1].hp<120,gearName)
    assert.equal(s.events.some(e=>e.kind==='fire'),['Bow','Pistol'].includes(gearName))
  }
})

test('projectiles cost ammo on release, with independent automatic reloads and reduced damage',()=>{
  for(const [name,capacity,damage,seconds] of [['Bow',3,9,3.5],['Pistol',4,6,3]]) {
    const s=fight(equipped(name),equipped(name),360)
    const [a,b]=s.players
    run(s,4,keys.heavy)
    assert.equal(a.ammo,capacity)
    a.attack=null // interrupted before release
    for(let t=0;t<300 && !a.reload;t++) tick(s,[keys.heavy,0])
    assert.equal(a.ammo,0)
    assert.equal(a.reload,seconds)
    assert.equal(b.ammo,capacity)
    const count=()=>s.events.filter(e=>e.kind==='fire').length
    assert.equal(count(),capacity)
    let ticks=0
    while(a.reload && ticks<300) {
      if(s.freeze<=0) ticks++
      tick(s,[keys.heavy,0])
    }
    assert.equal(ticks,seconds*60)
    assert.equal(count(),capacity)
    assert.equal(a.ammo,capacity)
    assert.equal(b.hp,120-damage*capacity)
    run(s,30,keys.heavy)
    assert.equal(a.ammo,capacity-1)
    assert.equal(count(),capacity+1)
  }
})

test('an empty ranged weapon leaves movement, punches and guard available',()=>{
  const s=fight(equipped('Bow'),healthy,300)
  const p=s.players[0]
  p.ammo=0;p.reload=3
  run(s,7,keys.heavy|keys.right)
  assert.ok(p.x> -150 && !p.attack)
  tick(s,[keys.guard,0])
  assert.ok(p.guard)
  tick(s,[keys.punch|keys.heavy,0])
  assert.equal(p.attack.name,'jab')
  s.players[1].hp=0
  run(s,160)
  assert.equal(s.round,2)
  assert.equal(s.players[0].ammo,3)
  assert.equal(s.players[0].reload,0)
})

test('dual blades need opposite hands, respect later gear and work on the bonus drawing',()=>{
  const [right,left]=dualExample
  const pair=rig([...body,...draw(right,left)])
  assert.equal(pair.stats.weapon,'Dual swords')
  assert.equal(pair.active.hand,'arm')
  assert.equal(pair.offhand.hand,'backArm')
  assert.equal(rig([...body,...draw(left,right)]).stats.weapon,'Dual swords')
  assert.equal(rig([...body,...draw(right,right)]).stats.weapon,'Greatsword')
  const cross=[[400,217],[400,196],[380,196],[420,196],[400,196],[400,85]]
  assert.equal(rig([...body,...draw(cross,left)]).stats.weapon,'Dual swords')
  const bonus=cleanDrawing([{points:left}],3,true)
  assert.equal(rig([...body,...draw(right),...bonus,...gear('Armor')]).stats.weapon,'Dual swords')
  assert.equal(rig([...body,...draw(right,left),...gear('Bow')]).stats.weapon,'Bow')
  const s=fight(pair.stats)
  run(s,1,keys.heavy)
  const tips=[]
  for(let i=0;i<35;i++) {
    const bones=skeleton(s.players[0],pair,s.elapsed)
    for(const g of [pair.active,pair.offhand]) {
      assert.ok(dist(gearPoint(g,bones,pair,0),bones[g.hand][2])<2)
    }
    tips.push([pair.active,pair.offhand].map(g=>gearPoint(g,bones,pair,g.tip)[1]))
    tick(s,[0,0])
  }
  assert.ok(tips.some(([a,b])=>a<b-100) && tips.some(([a,b])=>b<a-100))
  assert.equal(s.events.filter(e=>e.kind==='hit').length,1)
})

test('scythe supports an open or separate hooked blade, including mirrored strokes',()=>{
  const shaft=[[400,217],[400,80]], blade=[[400,80],[445,80],[485,95],[516,135]]
  for(const paths of [[shaft,blade],[[...shaft,...blade]],[blade,shaft]]) {
    for(const mirror of [true,false]) {
      const model=rig([...body,...draw(...paths.map(path=>path.map(([x,y])=>[mirror?600-x:x,y]).reverse()))])
      assert.equal(model.stats.weapon,'Scythe')
      assert.equal(model.gear.length,1)
    }
  }
})

test('a tie plays on, then the best-of-three pauses only at one win each',()=>{
  const s=fight()
  s.time=.01
  tick(s,[0,0])
  assert.ok(s.overtime)
  assert.equal(s.phase,'live')
  run(s,12,keys.punch)
  assert.equal(s.winner,0)
  run(s,300)
  assert.equal(s.round,2)
  assert.equal(s.phase,'live')
  assert.deepEqual(s.wins,[1,0])
  s.players[0].hp=0
  run(s,200)
  assert.equal(s.phase,'upgrade')
  assert.deepEqual(s.wins,[1,1])
  const third=createFight([healthy,equipped('Armor')],3,s.wins)
  run(third,170)
  third.players[1].hp=0
  run(third,160)
  assert.equal(third.phase,'done')
  assert.deepEqual(third.wins,[2,1])
})
test('two wins skip upgrades and end the duel',()=>{
  const s=fight()
  s.wins=[0,1];s.round=2;s.players[0].hp=0
  run(s,210)
  assert.equal(s.phase,'done')
  assert.equal(s.winner,1)
  assert.deepEqual(s.wins,[0,2])
})

