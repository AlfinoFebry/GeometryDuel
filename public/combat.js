import {clamp} from './ink.js'

export const keys = {left:1,right:2,jump:4,punch:8,heavy:16,guard:32,dash:64}
export const step = 1/60
export const edge = 485
export const ranged = {
  Pistol:{capacity:4,reload:3,damage:6},
  Bow:{capacity:3,reload:3.5,damage:9}
}
const moves = {
  // wind-up, active time, recovery, range, damage, impulse, projectile speed
  jab:       [.105,.09,.14,161, 6,180],
  cross:     [.125,.10,.16,176, 8,230],
  uppercut:  [.145,.13,.31,167,12,550],
  kick:      [.23, .13,.31,208,15,650],
  dive:      [.115,.19,.24,193,14,430],
  Club:      [.24, .14,.32,168,16,630],
  Spear:     [.195,.12,.32,181,13,470],
  Greatsword:[.32, .16,.38,184,22,730],
  Scythe:    [.30, .16,.37,183,19,660],
  'Dual swords':[.20,.13,.31,164,15,480],
  Bow:       [.36, .08,.42,  0,ranged.Bow.damage,380,870],
  Pistol:    [.17, .07,.48,  0,ranged.Pistol.damage,240,1550],
  Shield:    [.16, .18,.29,188,12,600]
}

export function reach(stats) {
  const name=stats.weapon==='Fists'?'kick':stats.weapon
  return moves[name][6]?580:moves[name][3]+(name==='Shield'?0:Math.min(125,stats.extent*.85))
}

function spawn(stats,i) {
  return {x:i?255:-255,y:0,dx:0,dy:0,face:i?-1:1,speed:0,walk:0,hp:stats.hp,stats,
    ammo:ranged[stats.weapon]?.capacity,reload:0,
    attack:null,stun:0,block:0,guard:false,poise:100,dash:0,cooldown:0,chain:0,
    chainTime:0,combo:0,comboTime:0,down:0,prev:0,buffer:0,bufferTime:0,parry:0}
}

export function createFight(stats,round=1,wins=[0,0]) {
  return {players:stats.map(spawn),round,wins:[...wins],time:60,elapsed:0,
    phase:'intro',delay:round===2?1.45:2.55,freeze:0,shots:[],events:[],winner:-1}
}

function event(s,kind,info={}) {
  s.events.push({kind,...info})
}

function attack(s,p,i,heavy) {
  const name=p.y<0?'dive':heavy?(p.stats.weapon==='Fists'?'kick':p.stats.weapon):
    ['jab','cross','uppercut'][p.chain]
  if(!heavy) {
    p.chain=(p.chain+1)%3
    p.chainTime=.73
  } else p.chain=0
  const [wind,active,recovery,range,damage,kb,projectile]=moves[name]
  p.attack={name,wind,active,total:wind+active+recovery,
    range:heavy&&name!=='dive'?reach(p.stats):range,damage,kb,projectile,t:0,hit:false}
  p.guard=false
  p.buffer=0
  p.bufferTime=0
  event(s,'swing',{i,heavy,name})
}

function strike(s,attacker,i,target,hit,dir) {
  const guard=target.guard && target.face===-dir
  const parry=guard && target.parry>0 && hit.owner==null
  const strong=hit.kb>=450
  if(guard && !parry) target.poise=Math.max(0,target.poise-(target.stats.shield?11:strong?38:24))
  const broken=guard&&target.poise===0
  const blocked=guard && !broken
  const damage=blocked?(target.stats.shield||parry?0:Math.floor(hit.damage*.12)):hit.damage
  target.hp=Math.max(0,target.hp-damage)
  target.dx=dir*hit.kb*(blocked?.3:1)
  if(!blocked) {
    target.stun=broken?.68:strong?.34:.21
    target.attack=null
    target.guard=false
    target.chain=0
    if(hit.name==='uppercut') target.dy=-480
    else if(strong && !target.y) target.dy=-175
    attacker.combo=attacker.comboTime>0 ? attacker.combo+1:1
    attacker.comboTime=.84
  } else {
    target.block=.12
    if(parry) {
      attacker.attack=null;attacker.dx=-dir*260;attacker.stun=.34;attacker.comboTime=0
      target.dx=0
    }
  }
  s.freeze=parry?.088:blocked?.04:target.hp===0?.17:strong?.096:.058
  event(s,blocked?'block':'hit',{i,dir,damage,broken,strong,parry,x:target.x-dir*21,
    y:target.y-(hit.name==='kick'?117:149),combo:blocked?0:attacker.combo,ko:!target.hp})
}

function updatePlayer(s,p,i,mask,dt) {
  const input=mask&~p.prev
  p.prev=mask
  const dir=Number(!!(mask&keys.right))-Number(!!(mask&keys.left))
  const opponent=s.players[1-i]
  if(p.reload>0) {
    p.reload=Math.max(0,p.reload-dt)
    if(p.reload<1e-8) {
      p.reload=0
      p.ammo=ranged[p.stats.weapon].capacity
    }
  }
  for (const k of ['stun','cooldown','chainTime','comboTime','block','dash','bufferTime','parry']) {
    p[k]=Math.max(0,p[k]-dt)
  }
  if(!p.chainTime) p.chain=0
  if(!p.bufferTime) p.buffer=0
  if(input&(keys.punch|keys.heavy|keys.dash|keys.jump)) {
    p.buffer=input&(keys.punch|keys.heavy|keys.dash|keys.jump)
    p.bufferTime=.145
  }
  if(p.attack) {
    const a=p.attack
    a.t+=dt
    if(a.t>=a.total) p.attack=null
    if(a.t< a.wind && a.t+dt>=a.wind && !a.projectile) p.dx=p.face*(a.name==='Shield'?690:a.kb>400?255:165)
  }
  const free=!p.stun&&!p.attack&&!p.dash
  if(free) p.face=opponent.x>p.x?1:-1
  p.guard=free && p.y===0 && !!(mask&keys.guard) && p.poise>0
  if(p.guard && (input&keys.guard)) p.parry=.095
  if(!p.guard&&!p.stun) p.poise=Math.min(100,p.poise+dt*28)
  p.speed=free && !p.guard?dir*350:0
  if(free && !p.guard) {
    const cmd=p.buffer || mask
    if((p.buffer&keys.dash)&&!p.cooldown && !p.y) {
      p.dx=1030*(dir||p.face);p.dash=.145;p.cooldown=.75;p.buffer=0
      event(s,'dash',{i,x:p.x,dir:Math.sign(p.dx)})
    } else if((p.buffer&keys.jump)&&p.y===0) {
      p.dy=-805;p.buffer=0
      event(s,'jump',{i,x:p.x})
    } else {
      const heavy=!!(cmd&keys.heavy) && (p.y<0 || p.ammo!==0)
      if(heavy || cmd&keys.punch) {
        attack(s,p,i,heavy)
        p.speed=0
      }
    }
  }
  // Let an advancing punch carry the fighter into range. Heavy windups
  // still plant the feet, and a close opponent can't be pushed indefinitely.
  if(p.attack && dir && !p.stun && !p.y) {
    const movingIn=dir===p.face && Math.abs(opponent.x-p.x)>135
    const light=['jab','cross','uppercut'].includes(p.attack.name)
    p.speed=dir*(movingIn?(light?217:94):dir!==p.face?65:0)
  }
  p.x=clamp(p.x+(p.dx+p.speed)*dt,-edge,edge)
  if(!p.dash) p.dx*=.845
  p.walk+=p.speed*dt*.032*p.face
  p.dy+=dt*2130
  p.y=Math.min(0,p.y+p.dy*dt)
  if(!p.y) {
    if(p.dy>340) event(s,'land',{i,x:p.x})
    p.dy=0
  }
}

function separate(a,b) {
  const gap=b.x-a.x
  if(Math.abs(gap)>=79 || Math.abs(a.y-b.y)>112) return
  const sign=gap<0?-1:1
  a.x=clamp((a.x+b.x)/2-39.5*sign, -edge+(sign<0?79:0),edge-(sign>0?79:0))
  b.x=a.x+79*sign
}

function resolveAttack(s,i) {
  const p=s.players[i], target=s.players[1-i], a=p.attack
  if(!a || a.hit || a.t<a.wind || a.t>a.wind+a.active) return
  if(a.projectile) {
    a.hit=true
    // Spend on release so a hit that cancels the wind-up costs no ammo.
    if(--p.ammo===0) p.reload=ranged[a.name].reload
    s.shots.push({owner:i,x:p.x+p.face*80,y:p.y-145,v:p.face*a.projectile,
      name:a.name,kb:a.kb,damage:a.damage})
    event(s,'fire',{i,x:p.x+p.face*105,y:p.y-143,name:a.name})
  } else if(Math.abs(p.y-target.y-(a.name==='dive'?-55:0))<119 &&
    (target.x-p.x)*p.face>=0 && Math.abs(target.x-p.x)<a.range) {
    a.hit=true
    strike(s,p,i,target,a,p.face)
  }
}

function finish(s) {
  const [a,b]=s.players
  const diff=a.hp/a.stats.hp-b.hp/b.stats.hp
  if(diff===0) {
    if(!a.hp) a.hp=b.hp=1
    s.overtime=true
    s.time=0
    return
  }
  s.winner=Number(diff<0)
  s.wins[s.winner]++
  s.phase='ko'
  s.delay=2.25
  s.shots=[]
  const loser=s.players[1-s.winner]
  loser.attack=null
  loser.guard=false
  loser.stun=0
  loser.dy=-375; loser.dx=-loser.face*530
  event(s,'ko',{winner:s.winner,timeout:s.time<=0&&!s.overtime})
}

// This advances exactly one fixed tick. Only the owner (local CPU match or
// server) changes state. Renderers consume events once, independently of FPS.
export function tick(s,masks) {
  const dt=step
  if(s.freeze>0){s.freeze-=dt;return}
  s.elapsed+=dt
  if(s.phase==='intro') {
    s.delay-=dt
    if(s.delay<=0){s.phase='live';event(s,'fight')}
    return
  }
  if(s.phase==='ko') {
    const loser=s.players[1-s.winner]
    loser.down+=dt
    s.players[s.winner].victory=loser.down
    loser.x=clamp(loser.x+loser.dx*dt,-edge,edge)
    loser.dx*=.957
    loser.dy+=dt*1500
    loser.y=Math.min(0,loser.y+loser.dy*dt)
    s.delay-=dt
    if(s.delay<=0) {
      const mode=s.wins[s.winner]===2?'done':s.round===2?'upgrade':'next'
      if(mode==='next') Object.assign(s,createFight(s.players.map(p=>p.stats),2,s.wins))
      else s.phase=mode
    }
    return
  }
  if(s.phase!=='live') return
  s.time=Math.max(0,s.time-dt)
  s.players.forEach((p,i)=>updatePlayer(s,p,i,masks[i],dt))
  separate(...s.players)
  // Resolve the earlier impact first. Alternate exact ties across ticks.
  let first=(Math.round(s.elapsed*60)%2)
  const [a,b]=s.players.map(p=>p.attack)
  if(a&&b&&a.t-a.wind!==b.t-b.wind) first=Number(a.t-a.wind<b.t-b.wind)
  resolveAttack(s,first);resolveAttack(s,1-first)
  s.shots=s.shots.filter(shot=>{
    const v=s.players[1-shot.owner]
    shot.x+=shot.v*dt
    if(Math.abs(shot.x-v.x)<35 && shot.y<v.y-50 && shot.y>v.y-230) {
      strike(s,s.players[shot.owner],shot.owner,v,shot,Math.sign(shot.v))
      return false
    }
    return Math.abs(shot.x)<650
  })
  if(s.players.some(p=>p.hp<=0)||!s.time) finish(s)
}

export function bot() {
  let think=0,action=0,counter=0
  return function decide(s,difficulty=1) {
    if(s.phase!=='live') return 0
    const [other,p]=s.players
    const d=Math.abs(p.x-other.x), forward=p.face>0?keys.right:keys.left
    const back=p.face>0?keys.left:keys.right
    if(p.block>0 && !p.stun && difficulty>0) counter=.25
    if(counter>0) {
      counter-=step
      return action=d<149||p.reload?keys.punch|forward:keys.heavy|forward
    }
    if((think-=step)>0) return action
    const r=Math.random()
    const skill=[.4,.71,.92][difficulty]
    think=.023+(1-skill)*.27+Math.random()*.105
    if(p.stun) return action=0
    const atk=other.attack
    const threat=atk && !atk.hit && d<atk.range+42 && atk.t>=atk.wind-.12
    if((threat||s.shots.some(x=>Math.abs(x.x-p.x)<330)) && r<skill*.91) {
      think=.18
      return action=keys.guard
    }
    if(p.reload) {
      action=d>150?forward:keys.punch|forward
    } else if(d>reach(p.stats)*.94) {
      action=r<.08?keys.jump|forward:r>.92?keys.dash|forward:forward
    } else if(atk && !atk.hit && d<atk.range+25 && r<skill) {
      action=(difficulty===2||r<.4)?keys.guard:back
    } else if(r>skill) {
      action=Math.random()<.45?back:0
    } else if(d>145) action=r<.3?forward:keys.heavy
    else action=r<.33?keys.punch:r<.56?keys.heavy:keys.guard
    return action
  }
}

