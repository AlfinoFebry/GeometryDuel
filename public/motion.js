import {clamp,lerp,mix,dist} from './ink.js'

// Local +x faces the opponent. +y points down and +z toward the camera.
// Key poses specify pelvis, shoulders, skull, rear fist, leading fist,
// rear foot, leading foot and the implement angle in radians.
const ready=[-7,-83, 11,-143, 27,-190, -14,-104, 86,-158, -75,0, 65,0, -.88]
const guard=[-16,-75, 0,-132, 15,-172, 44,-181, 55,-156, -79,0, 58,0, -1.4]
const recoil=[-24,-80, -46,-137, -71,-179, -92,-87, 4,-106, -91,0, 43,-10, -.2]
const coil=[-23,-71, -30,-136, -17,-184, -75,-108, 46,-150, -75,0, 58,0, -2.2]
const windup=[-29,-66, -42,-128, -42,-174, -94,-176, -52,-215, -76,0, 68,0, -2.7]
const launch=[6,-74, 28,-132, 53,-179, -45,-110, 107,-141, -81,0, 74,0, -.2]
const aims={
  jab:[12,-81, 35,-141, 50,-188, 29,-149, 146,-158, -74,0, 74,0, -.35],
  cross:[22,-74, 54,-132, 77,-177, 165,-150, 41,-136, -68,-4, 80,0, -.7],
  uppercut:[18,-99, 39,-162, 55,-210, -11,-131, 112,-239, -58,-15, 71,0, -1.5],
  kick:[22,-105, -12,-160, -20,-204, -82,-142, 41,-183, -18,0, 179,-129, -1],
  dive:[14,-78, -31,-129, -38,-179, -93,-167, 41,-134, -44,-21, 154,-6, -.3],
  Club:[19,-68, 52,-128, 73,-168, -33,-99, 137,-119, -69,0, 81,0, .31],
  Spear:[28,-66, 70,-117, 94,-159, 66,-119, 162,-132, -70,0, 103,0, -.03],
  Greatsword:[26,-60, 67,-108, 90,-150, 123,-81, 142,-94, -71,0, 100,0, .56],
  Scythe:[25,-68, 59,-131, 78,-172, 91,-144, 150,-137, -79,0, 97,0, .04],
  'Dual swords':[22,-73, 47,-140, 61,-185, 109,-127, 145,-153, -66,0, 83,0, .23],
  Shield:[16,-73, 47,-133, 60,-170, 21,-114, 127,-136, -71,0, 88,0, -1.45],
  Bow:[1,-91, 6,-157, 19,-203, 47,-153, 104,-149, -68,0, 70,0, 0],
  Pistol:[-4,-84, 6,-147, 19,-194, 75,-152, 103,-160, -74,0, 71,0, -.14]
}
const prep={
  jab:[-9,-80, 4,-144, 21,-191, 30,-156, 47,-118,-74,0, 70,0, -1],
  cross:coil,
  uppercut:[-1,-43, 17,-103, 47,-145, 47,-122, 2,-65, -73,0, 62,0, -.2],
  kick:[-12,-95, 9,-153, 18,-200, -42,-134, 68,-158, -29,0, 43,-70, -1],
  dive:coil,
  Spear:[-28,-74, -50,-131, -44,-181, -107,-108, 21,-139, -95,0, 43,0, -.24],
  Pistol:[9,-84, 19,-149, 35,-194, 86,-143, 115,-149, -74,0, 71,0, 0],
  Bow:[0,-87, 0,-149, 15,-196, -30,-154, 99,-145, -68,0, 70,0, 0],
  Scythe:[-28,-76, -44,-136, -35,-184, -28,-172, -64,-211, -86,0, 59,0, -2.65],
  'Dual swords':[-20,-65, -14,-125, 3,-170, -73,-99, 2,-215, -72,0, 63,0, -2.38],
  Club:windup, Greatsword:windup, Shield:coil
}
// A high reaping arc and two counter-rotating slashes. At the damage
// frame both sword tips pass through the same target, with one hit check.
export const blades={
  Scythe:{
    sweep:.18,
    mid:[-4,-87, 12,-153, 28,-197, 32,-167, 80,-224, -86,0, 78,0, -1.14],
    finish:[29,-50, 66,-97, 90,-139, 62,-83, 109,-63, -87,0, 111,0, .95]
  },
  'Dual swords':{
    sweep:.132,
    mid:[3,-78, 18,-147, 31,-195, 53,-103, 82,-211, -74,0, 75,0, -.98],
    finish:[24,-65, 49,-122, 69,-164, 137,-180, 94,-78, -72,0, 90,0, 1.07]
  }
}
const fallen=[-44,-16, -110,-15, -157,-23, -171,-5, -83,-3, 54,0, 69,-1, .1]
const win=[-4,-95, 0,-161, 5,-210, -37,-84, 38,-247, -61,0, 49,0, -1.2]
const blend=(a,b,t)=>a.map((x,i)=>mix(x,b[i],clamp(t)))
export const ease=t=>1-(1-clamp(t))**3
export const smooth=t=>clamp(t)**2*(3-2*clamp(t))

function keyframe(player,time,seed) {
  const p=player, wave=Math.sin(time*4.7+seed*2.8)
  const k=ready.slice()
  for(const i of [1,3,5,7,9]) k[i]+=wave*(i===5?4:3)
  k[8]+=Math.sin(time*3+seed)*5
  k[7]+=Math.cos(time*4.7)*4
  k[2]+=wave*2
  k[4]+=wave*3
  const weapon=p.stats.weapon
  if(weapon==='Bow'||weapon==='Shield') k[14]=0
  if(weapon==='Pistol'||weapon==='Spear') k[14]=-.32
  if(weapon==='Greatsword') {k[6]=43;k[7]=-120;k[8]=64;k[9]=-132;k[14]=-1.27}
  if(weapon==='Scythe') {k[6]=16;k[7]=-119;k[8]=52;k[9]=-158;k[14]=-.65}
  if(weapon==='Dual swords') {k[6]=-48;k[7]=-116;k[14]=-.78}
  if(p.down) {
    const t=clamp(p.down/.52)
    return blend(recoil,fallen,ease(t))
  }
  if(p.victory) return blend(k,win,smooth((p.victory-.45)/.56))
  if(p.stun) return blend(k,recoil,ease(p.stun/.24))
  if(p.guard) {
    const pose=guard.slice()
    pose[0]-=p.block*85;pose[2]-=p.block*130
    return pose
  }
  if(p.dash) return blend(k,launch,.95)
  const attack=p.attack
  if(attack) {
    const {t,wind,active,total,name}=attack
    const cock=prep[name], extension=aims[name]
    const blade=blades[name]
    if(blade) {
      const start=wind-blade.sweep
      if(t<start) return blend(k,cock,smooth(t/start))
      if(t<wind) {
        // Smooth acceleration through the middle pose without a kink in the tip path.
        const u=((t-start)/blade.sweep)**1.25
        return cock.map((v,i)=>mix(v,extension[i],u)+
          4*u*(1-u)*(blade.mid[i]-(v+extension[i])*.5))
      }
      if(t<wind+active) return blend(extension,blade.finish,ease((t-wind)/active))
      return blend(blade.finish,k,smooth((t-wind-active)/(total-wind-active)))
    }
    const release=Math.min(wind*.48,.098)
    const windTime=name==='Bow'?.07:release
    if(t<wind-windTime) return blend(k,cock,smooth(t/(wind-windTime)))
    if(t<wind+.02) return blend(cock,extension,ease((t-wind+windTime)/(windTime+.02)))
    const follow=extension.slice()
    const part=name==='cross'?6:8
    follow[part]+=5
    follow[3]+=5
    if(name==='Greatsword'||name==='Club') {
      follow[9]+=41;follow[8]-=20;follow[14]+=.58
    }
    if(name==='uppercut') {follow[8]-=25;follow[9]-=17}
    if(t<wind+active) return blend(extension,follow,smooth((t-wind-.02)/(active-.02)))
    return blend(follow,k,smooth((t-wind-active)/(total-wind-active)))
  }
  if(p.y<0) return blend(k,[-2,-97, 11,-155, 30,-200, -63,-126, 72,-187,
    -78,-45, 81,-44, -.65],ease(-p.y/40))
  if(Math.abs(p.speed)>0) {
    const w=p.walk, stride=Math.sin(w),bob=Math.abs(Math.cos(w))*9
    const run=p.speed*p.face>0
    k[1]=-80+bob;k[2]=run?32:-19;k[3]=-135+bob;k[4]=run?60:-6;k[5]=-177+bob
    k[6]=k[2]+stride*78;k[7]=-101-stride*35+bob;k[8]=k[2]-stride*78;k[9]=-107+stride*35+bob
    k[10]=-stride*83;k[11]=Math.min(0,-Math.cos(w)*49)
    k[12]=stride*83;k[13]=Math.min(0,Math.cos(w)*49)
  }
  return k
}

// Two-link inverse kinematics with a soft extension limit. Preserve small
// differences in the artist's proportions while both feet hit the ground.
function ik(a,b,len,sign,depth) {
  const d=Math.max(1,dist(a,b))
  const height=Math.sqrt(Math.max(0,len**2-d**2))*.5*sign
  return [(a[0]+b[0])*.5-(b[1]-a[1])*height/d,
    (a[1]+b[1])*.5+(b[0]-a[0])*height/d,depth]
}

export function skeleton(p,rig,time,seed=0,memory=null) {
  let frame=keyframe(p,time,seed)
  if(memory) {
    // Filter locomotion in world space, without delaying the instant of contact.
    const dt=time-(memory.time??-1)
    const respond=p.stun?52:p.attack||p.dash?66:p.guard?48:28
    if(memory.pose && !blades[p.attack?.name] && dt>=0 && dt<.15 && memory.facing===p.face) {
      frame=blend(memory.pose,frame,1-Math.exp(-dt*respond))
    }
    memory.pose=frame
    memory.time=time
    memory.facing=p.face
  }
  const xyz=(i,z)=>[frame[i],frame[i+1],z]
  const hip=xyz(0,0),shoulder=xyz(2,0),head=xyz(4,1)
  const neck=lerp(head,shoulder,.47).concat(0)
  const bones={head,neck:[neck,shoulder],spine:[shoulder,hip],angle:frame[14]}
  if(rig.offhand) {
    // Hold the rear blade outside the back leg. Delay the rising cut a
    // fraction so its trail crosses the descending one at the impact.
    bones.rearAngle=2.38
    if(p.attack?.name==='Dual swords') {
      const {t,wind,active,total}=p.attack
      const sweep=blades['Dual swords'].sweep
      bones.rearAngle=t<wind+active?
        mix(2.38,-1.04,smooth((t-wind+sweep)/(.082+sweep))):
        mix(-1.04,2.38,smooth((t-wind-active)/(total-wind-active)))
    }
  }
  for(const [i,key] of ['backArm','arm','backLeg','leg'].entries()) {
    const leg=i>1, depth=(i%2?1:-1)*(leg?23:31)
    const origin=leg?hip:shoulder
    const end=xyz(i*2+6,depth)
    const raw=rig.root
    const base=dist(raw[key],leg?raw.hip:raw.shoulder)
    const len=leg?clamp(117+(base-106)*.35,108,130):clamp(94+(base-81)*.4,82,105)
    const bend=leg?-1:1
    const middle=ik(origin,end,len,bend,depth*.75)
    // Rear limbs fold opposite the extended limb while running backwards.
    if(!leg) {
      const fold=smooth((origin[0]+12-end[0])/33)
      middle[1]=mix(middle[1],origin[1]+12,fold)
      middle[0]=mix(middle[0],origin[0]-47,fold)
    }
    if(leg && key==='backLeg' && !p.speed && !p.y && !p.down) middle[0]-=23
    bones[key]=[origin,middle,end]
  }
  if(['Greatsword','Spear','Scythe'].includes(p.attack?.name)) {
    const lead=bones.arm[2],spacing={Greatsword:19,Spear:45,Scythe:34}[p.attack.name]
    const gripAngle=frame[14]+(rig.active?.shaftAngle||0)
    const grip=[lead[0]-spacing*Math.cos(gripAngle),lead[1]-spacing*Math.sin(gripAngle),16]
    bones.backArm=[shoulder,ik(shoulder,grip,93,1,-14),grip]
  }
  if(!rig.offhand && p.stats.weapon!=='Fists' && ['jab','cross','uppercut'].includes(p.attack?.name)) {
    // The non-striking hand holds the weapon during an unarmed combo.
    bones.pocket=p.attack.name==='cross'?'arm':'backArm'
  }
  return bones
}

export function deform(binding,bones) {
  const out=[0,0,0]
  for(const b of binding) {
    const bone=bones[b.key]
    if(b.key==='head') return [bone[0]+b.x,bone[1]+b.y,bone[2]]
    const part=bone.length===2?0:b.t<.5?0:1
    const a=bone[part],z=bone[part+1]
    const t=clamp(bone.length===2?b.t:b.t*2-part,-.55,1.55)
    const len=dist(a,z)||1
    const h=clamp(b.h,-58,58)
    out[0]+=(mix(a[0],z[0],t)-(z[1]-a[1])*h/len)*b.weight
    out[1]+=(mix(a[1],z[1],t)+(z[0]-a[0])*h/len)*b.weight
    out[2]+=mix(a[2],z[2],t)*b.weight
  }
  return out
}

export function gearPoint(g,bones,rig,index) {
  const [x,y]=g.offsets[index]
  const armor=g.kind==='Armor', shield=g.kind==='Shield'
  const rear=g===rig.offhand
  const stowed=!armor && !rear && g!==rig.active && !shield
  const origin=armor?lerp(...bones.spine,.4):stowed?bones.spine[0]:
    rear||shield&&g!==rig.active?bones.backArm[2]:bones[bones.pocket||'arm'][2]
  const angle=armor?Math.atan2(bones.spine[1][1]-origin[1],bones.spine[1][0]-origin[0])-Math.PI/2:
    shield||g.kind==='Bow'?0:stowed?-2.1:rear?bones.rearAngle:bones.pocket==='backArm'?-2.52:bones.angle
  return [origin[0]+Math.cos(angle)*x-Math.sin(angle)*y,
    origin[1]+Math.sin(angle)*x+Math.cos(angle)*y,stowed||rear?-34:37]
}

