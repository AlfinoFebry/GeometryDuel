import test from 'node:test'
import assert from 'node:assert/strict'
import {circle,rig,cleanDrawing,gearExamples,dist,sample,template} from '../public/ink.js'

// These procedurally perturbed guide shapes catch regressions. They are
// deliberately reproducible and do not estimate real human recognition rates.
function generator(seed) {
  return (spread=1)=>{
    seed=Math.imul(48271,seed)>>>0
    return (seed/4294967296*2-1)*spread
  }
}

test('360 varied bodies bind near the drawn spine, wrists and ankles, including overlapping shields',()=>{
  const jitter=generator(21)
  for(let i=0;i<360;i++) {
    const radius=34+jitter(13),lean=jitter(26),x=300+lean,y=90+jitter(12)
    const shoulder=[300+lean*.6,y+radius+26+jitter(14)],hip=[300,240+jitter(18)]
    const arms=[[205+jitter(20),201+jitter(62)],shoulder,[393+jitter(21),201+jitter(56)]]
    const legs=[[230+jitter(28),380+jitter(22)],hip,[367+jitter(32),380+jitter(20)]]
    const figure=[circle(x,y,radius),[[x,y+radius],shoulder,hip],arms,legs]
    const paths=figure.map(points=>({points:sample(points,8).map(([x,y])=>[x+jitter(2),y+jitter(2)])}))
    const item=gearExamples[i%(gearExamples.length+1)]
    if(item){
      const [x,y]=arms[2]
      paths.push({points:item[2].map(([a,b])=>item[0]==='Armor'?[a,b]:[a+x-400,b+y-217])})
    }
    const model=rig(cleanDrawing(paths))
    const expected={shoulder,hip,backArm:arms[0],arm:arms[2],backLeg:legs[0],leg:legs[2],head:[x,y]}
    for(const [key,point] of Object.entries(expected)){
      assert.ok(dist(model.toLocal(point),model.root[key])<12,'case '+i+' / '+key)
    }
    assert.ok(Object.values(model.present).every(Boolean),'missing bone in case '+i)
    assert.equal(model.gear[0]?.kind,item?.[0],'gear in case '+i)
  }
})

test('mirrored, scaled, reversed and jittered examples keep their item type',()=>{
  const jitter=generator(1141)
  for(const [name,,points] of gearExamples){
    for(let n=0;n<120;n++) {
      const mirror=jitter()>0?-1:1,scale=.8+jitter(.16),x0=300+jitter(72),y0=230+jitter(26)
      const paths=[...template(),{points}].map(stroke=>{
        const pts=sample(stroke.points,8).map(([x,y])=>
          [x0+(x-300)*scale*mirror+jitter(2.6),y0+(y-225)*scale+jitter(2.6)])
        return {points:jitter()>0?pts:pts.reverse()}
      })
      assert.equal(rig(cleanDrawing(paths)).gear[0]?.kind,name,name+' variant '+n)
    }
  }
})

