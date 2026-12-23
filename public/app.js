import {prepareUI,icon,$,toast,keysHtml,hud,updateHud} from './ui.js'
import {rig,rival,cleanDrawing,hpBase,gearExamples,dualExample} from './ink.js'
import {keys,bot,createFight,tick,step,ranged} from './combat.js'
import {Arena} from './arena.js'
import {Board} from './board.js'
import * as sound from './sound.js'
import {readSetting,saveSetting} from './storage.js'
import {patch} from './patch.js'
import {visitor,notifyPresence} from './presence.js'

prepareUI()
const arena=new Arena($('arena'))
const board=new Board(entries=>send({type:'draft',entries}),ready)
const modal=$('modal')
const savedName=readSetting('name')?.trim().slice(0,16)
let name=savedName||'Player 1'
let difficulty=Number(readSetting('difficulty')??1)
const motionSetting=readSetting('reduced')
let reduced=motionSetting===null?matchMedia('(prefers-reduced-motion:reduce)').matches:motionSetting==='yes'
let scene='home',online=false,socket=null,me=0,names,deadline=0,initial
let fight,rigs,cpu,accumulator=0,lastFrame=0,searchStarted=0,auto=true,mask=0,pulses=0
let previousSnapshot,snapshotTime=0,lastHud=''
const buttons=new Map()
const codes={KeyA:'left',KeyD:'right',ArrowLeft:'left',ArrowRight:'right',KeyW:'jump',
  ArrowUp:'jump',Space:'dash',KeyJ:'punch',KeyK:'heavy',KeyL:'guard',ShiftLeft:'guard'}

$('playerName').textContent=name
$('keyGuide').innerHTML=keysHtml
$('expand').hidden=!document.fullscreenEnabled

function screen(id) {
  modal.close()
  $('toast').hidden=true
  scene=id
  notifyPresence(!online && (id==='studio'||id==='fight'))
  document.querySelectorAll('.screen').forEach(s=>s.hidden=s.id!==scene)
  $('utilities').hidden=scene==='studio'||scene==='fight'
  $(scene).scrollTop=0
  document.activeElement?.blur()
  release()
}
function disconnect() {
  if(socket) {
    socket.onclose=socket.onmessage=socket.onerror=socket.onopen=null
    socket.close()
    socket=null
  }
}
function home() {
  disconnect()
  online=false
  me=0
  screen('home')
}
function dialog(title,markup,init) {
  release()
  $('modalTitle').textContent=title
  $('dialogContent').innerHTML=markup
  if(!modal.open) modal.showModal()
  modal.scrollTop=0
  init?.()
}
$('close').onclick=()=>modal.close()
modal.addEventListener('click',e=>{if(e.target===modal) modal.close()})
document.addEventListener('pointerdown',sound.unlock,{passive:true})
document.addEventListener('keydown',sound.unlock)
document.addEventListener('click',e=>{if(e.target.closest('button')) sound.play('button')},true)
function soundIcon() {
  const label=sound.muted?'Enable audio':'Mute audio'
  $('sound').title=label
  $('sound').setAttribute('aria-label',label)
  $('sound').innerHTML=icon(sound.muted?'mute':'sound')
}
soundIcon()
$('sound').onclick=()=>{sound.toggle();sound.unlock();soundIcon();sound.play('ready')}
$('expand').onclick=async()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {toast('This browser blocked full screen.')}
}
document.onfullscreenchange=()=>{
  const full=document.fullscreenElement
  $('expand').innerHTML=icon(full?'contract':'expand')
  $('expand').title=full?'Exit full screen':'Full screen'
  $('expand').setAttribute('aria-label',$('expand').title)
}
function playerName(firstVisit=false) {
  dialog(firstVisit?'Choose a name':'Player name',
    '<form id="nameForm"><label for="newName">Your opponent will see this name.</label>'+
    '<div class="nameField"><img src="/art/mark.svg" alt=""><input id="newName" type="text" placeholder="Player name" maxlength="16" required autocomplete="nickname" spellcheck="false" aria-describedby="nameHint"></div>'+
    '<small id="nameHint">Up to 16 characters</small><button class="brush">Save name</button></form>',()=>{
    const input=$('newName')
    input.value=firstVisit?'':name
    input.focus()
    input.select()
    input.oninput=()=>input.setCustomValidity('')
    $('nameForm').onsubmit=e=>{
      e.preventDefault()
      const next=input.value.trim()
      if(!next) {
        input.setCustomValidity('Your name needs at least one visible character.')
        input.reportValidity()
        return
      }
      name=next
      saveSetting('name',name)
      $('playerName').textContent=name
      modal.close()
    }
  })
}
$('profile').onclick=()=>playerName()

function patchNotes() {
  const changes=patch.changes.map(([item,detail])=>'<li><b>'+item+'</b> '+detail+'</li>').join('')
  dialog('Patch notes','<p class="patchTitle">'+patch.title+'</p>'+
    '<ul class="changes">'+changes+'</ul><button class="brush" id="notesDone">Got it</button>',()=>{
    $('notesDone').onclick=()=>modal.close()
    $('notesDone').focus({preventScroll:true})
    saveSetting('seenPatch',patch.id)
  })
}
$('patchNotes').onclick=patchNotes

function showNewPatch() {
  if(readSetting('seenPatch')!==patch.id) patchNotes()
}

const audioSettings='<label class="row">Sound effects<input id="audioToggle" type="checkbox"></label><label class="row">Reduce camera motion<input id="motion" type="checkbox"></label>'
function configureAudio() {
  $('audioToggle').checked=!sound.muted
  $('audioToggle').onchange=$('sound').onclick
  $('motion').checked=reduced
  $('motion').onchange=()=>{
    reduced=$('motion').checked
    saveSetting('reduced',reduced?'yes':'no')
  }
}
$('settings').onclick=()=>dialog('Settings',
  '<label class="row">CPU difficulty<select id="difficulty"><option>Easy</option><option>Normal</option><option>Hard</option></select></label>'+audioSettings+
  '<button class="brush" id="closeSettings">Done</button>',()=>{
    $('difficulty').selectedIndex=difficulty
    $('difficulty').onchange=()=>{difficulty=$('difficulty').selectedIndex;saveSetting('difficulty',difficulty)}
    configureAudio()
    $('closeSettings').onclick=()=>modal.close()
  })

const help=()=>dialog('How to play',
  '<p><b>Find match</b> pairs two players on this server. Open a second tab to test it. Practice against the CPU for untimed drawing.</p>'+
  '<h3>Draw in six strokes</h3><p>Each pen lift uses one stroke. Try a circle, a spine, one line for both arms and a V for both legs. Connected, balanced bodies earn up to 40 extra HP.</p>'+
  '<p>Draw gear near a hand. A straight line becomes a club. Use <b>Edit stroke</b> to fix a guess or choose a weapon. The newest offensive weapon powers your heavy attack.</p>'+
  '<h3>Fight to two wins</h3><div class="bindings">'+keysHtml+'</div>'+
  '<p>Power uses a weapon or a kick. Hold Guard to block, or tap just before a melee hit to parry it. Release to refill the thin guard bar.</p>'+
  '<p>Pistols and bows reload automatically when empty. Watch the marks below your HP. You can still move, punch and guard while reloading.</p>'+
  '<p>At <b>1–1</b>, add three strokes. Armor adds 12 HP. A shield strengthens your guard. Win by knockout or by health percentage at the bell. A tie sends the fight into sudden death.</p>'+
  '<button class="brush" id="gotIt">Got it</button>',()=>$('gotIt').onclick=()=>modal.close())
$('help').onclick=$('studioHelp').onclick=help
$('equipmentHelp').onclick=()=>{
  const examples=gearExamples.map(([label,description,points])=>[label,description,[points]])
  examples.splice(3,0,['Dual swords','Draw a Greatsword at each hand. Power crosses both blades in one cut.',dualExample])
  const gearList=examples.map(([label,description,paths])=>{
    const points=paths.flat()
    const supply=ranged[label]
    if(supply) description+=' '+supply.capacity+' shots, '+supply.damage+' damage each. Reloads in '+supply.reload+'s.'
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
    const box=[Math.min(...xs)-8,Math.min(...ys)-8,Math.max(...xs)-Math.min(...xs)+16,
      Math.max(...ys)-Math.min(...ys)+16]
    return '<div class="gearExample"><svg viewBox="'+box.join(' ')+'" aria-hidden="true">'+
      paths.map(path=>'<polyline points="'+path.join(' ')+'"/>').join('')+'</svg><div><b>'+label+'</b><br>'+description+'</div></div>'
  })
  dialog('Gear guide','<p>Draw near a hand or over the chest. Dual swords take two strokes. The rest take one. Use <b>Edit stroke</b> to fix a guess.</p>'+
    gearList.join('')+'<p>Power uses the last offensive item you drew. A shield or armor works alongside it.</p>'+
    '<button class="brush" id="gearDone">Keep drawing</button>',()=>$('gearDone').onclick=()=>modal.close())
}
$('health').onclick=()=>{
  const {scores,stats}=board.model
  const table=[['Starting health',hpBase],['Head shape',scores.head+' / 9'],['Connected body',scores.body+' / 9'],
    ['Arms and legs',scores.limbs+' / 16'],['Balance',scores.balance+' / 6'],['Armor',stats.armor?12:0]]
  dialog(stats.hp+' HP',table.map(([k,v])=>'<div class="row">'+k+'<b>+'+v+'</b></div>').join('')+
    '<p>Close the head loop, join the limbs to the spine and balance the two sides. Missing limbs get a light fallback line.</p>')
}
function leave() {
  if(modal.open){modal.close();return}
  const paused=scene==='fight'&&!online
  dialog(paused?'Paused':'Leave match?',
    (online?'<p>The match continues while this is open. Leaving ends the duel for both players.</p>':'')+
    (scene==='fight'?'<div class="bindings">'+keysHtml+'</div>':'')+audioSettings+
    '<button id="resume" class="brush">'+(scene==='fight'?'Resume':'Keep drawing')+'</button>'+
    '<button id="quit" class="plain under">Leave match</button>',()=>{
      configureAudio()
      $('resume').onclick=()=>modal.close()
      $('quit').onclick=home
    })
}
$('leave').onclick=$('pause').onclick=leave
$('menu').onclick=home
$('again').onclick=()=>online?search():solo()

function send(data) {
  if(socket?.readyState===WebSocket.OPEN) socket.send(JSON.stringify(data))
}
function search() {
  disconnect()
  online=true
  auto=true
  searchStarted=performance.now()
  screen('search')
  $('searchTitle').textContent='Finding a match'
  $('waitMore').hidden=false
  $('waitMore').textContent='Wait for a player'
  $('searchInfo').textContent='Looking for another player…'
  socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/match')
  socket.onopen=()=>send({type:'join',name,visitor})
  socket.onmessage=event=>{
    const msg=JSON.parse(event.data)
    if(msg.type==='draw') {
      names=msg.names;me=msg.i
      studio(msg.base,msg.bonus,msg.seconds)
    }
    if(msg.type==='locked') $('rivalStatus').textContent=names[1-me]+' is ready'
    if(msg.type==='play') start(msg.drawings,msg.state)
    if(msg.type==='frame') {
      previousSnapshot=fight
      fight=msg.state
      snapshotTime=performance.now()
      consume()
      if(fight.phase==='done') result()
    }
    if(msg.type==='left') {home();toast('Your opponent left the match.')}
  }
  socket.onclose=()=>{
    if(scene==='search') {
      auto=false
      $('searchTitle').textContent='Server offline'
      $('searchInfo').textContent='Multiplayer is unavailable. You can still play the CPU.'
      $('waitMore').hidden=true
    } else if(online&&scene!=='result') {home();toast('Match disconnected. Try finding a new match.')}
  }
}
function solo() {
  disconnect();online=false;me=0
  names=[name,'CPU']
  studio([],false,0)
}
$('find').onclick=search
$('solo').onclick=$('cpuNow').onclick=solo
$('cancel').onclick=home
$('waitMore').onclick=()=>{
  auto=!auto
  if(auto) searchStarted=performance.now()
  $('waitMore').textContent=auto?'Wait for a player':'Enable CPU fallback'
}

function studio(base,bonus,seconds) {
  screen('studio')
  deadline=seconds?Date.now()+seconds*1000:0
  $('rivalStatus').textContent=online?'Matched with '+names[1-me]:'Practice vs CPU'
  $('drawClock').textContent=''
  board.start(base,bonus,me)
  sound.play('ready')
}
function ready(entries) {
  sound.play('ready')
  if(online) {
    send({type:'ready',entries})
    $('rivalStatus').textContent='Waiting for '+names[1-me]
  } else {
    const drawings=[[...board.base,...cleanDrawing(entries,board.limit,board.bonus)],rival(board.bonus)]
    const state=createFight(drawings.map(d=>rig(d).stats),board.bonus?3:1,board.bonus?[1,1]:[0,0])
    start(drawings,state)
  }
}
function start(drawings,state) {
  initial=$('paper').parentElement.getBoundingClientRect()
  fight=state
  rigs=drawings.map(rig)
  accumulator=0
  lastHud=''
  previousSnapshot=null
  cpu=bot()
  arena.reset()
  screen('fight')
  hud(names,me)
  updateHud(fight)
  sound.play('swing',true)
}
function consume() {
  if(!fight.events.length) return
  arena.effects(fight.events)
  for(const e of fight.events) sound.play(e.kind,e.strong||e.heavy)
  fight.events=[]
}
function result() {
  disconnect()
  screen('result')
  const won=fight.winner===me
  $('resultTitle').textContent=won?'Victory!':'Defeat'
  $('resultDetail').textContent=names[fight.winner]+' wins the duel'
  $('score').innerHTML=fight.wins[0]+' – <span>'+fight.wins[1]+'</span>'
  $('result').querySelector('.black').classList.toggle('lost',fight.winner===1)
  $('result').querySelector('.red').classList.toggle('lost',fight.winner===0)
  $('again').innerHTML=online?icon('swords')+'Find match':icon('redo')+'Play again'
}
function setInput() {
  let next=0
  for(const key of buttons.values()) next|=keys[key]
  if(mask===next) return
  pulses|=next&~mask
  mask=next
  if(online&&scene==='fight') send({type:'key',mask})
}
function release() {
  buttons.clear()
  setInput()
  pulses=0
  document.querySelectorAll('.held').forEach(b=>b.classList.remove('held'))
}
window.addEventListener('blur',release)
window.addEventListener('keydown',e=>{
  if(modal.open) return
  if(e.code==='Escape') {
    if(scene==='search'||scene==='result') home()
    else if(scene==='studio'||scene==='fight') {e.preventDefault();leave()}
    return
  }
  if(scene==='studio'&&(e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
    e.preventDefault()
    if(e.shiftKey||e.code==='KeyY') board.redo()
    else board.undo()
  }
  if(scene!=='fight'||!codes[e.code]) return
  e.preventDefault()
  buttons.set(e.code,codes[e.code])
  setInput()
})
window.addEventListener('keyup',e=>{buttons.delete(e.code);setInput()})
for(const b of document.querySelectorAll('[data-key]')) {
  b.onpointerdown=e=>{
    b.setPointerCapture(e.pointerId)
    b.classList.add('held')
    buttons.set(e.pointerId,b.dataset.key)
    setInput()
  }
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{
    b.classList.remove('held')
    buttons.delete(e.pointerId);setInput()
  }
  b.oncontextmenu=e=>e.preventDefault()
}
function paintFight(t,dt) {
  if(!online) {
    if(modal.open) return
    accumulator+=dt
    while(accumulator>=step) {
      tick(fight,[mask|pulses,cpu(fight,difficulty)])
      pulses=0
      accumulator-=step
      consume()
      if(fight.phase==='upgrade') return studio(cleanDrawing(board.entries),true,0)
      if(fight.phase==='done') return result()
    }
  }
  const line=[fight.round,Math.ceil(fight.time),...fight.wins,...fight.players.flatMap(p=>
    [p.hp,Math.round(p.poise),p.ammo,Math.ceil(p.reload*10)])].join(',')
  if(lastHud!==line){updateHud(fight);lastHud=line}
  let render=fight
  if(online && previousSnapshot?.round===fight.round && !fight.freeze) {
    const alpha=Math.max(0,Math.min(1,(t-snapshotTime)/33))
    render={...fight,players:fight.players.map((p,i)=>{
      const prev=previousSnapshot.players[i]
      return {...p,x:prev.x+(p.x-prev.x)*alpha,y:prev.y+(p.y-prev.y)*alpha}
    })}
  }
  arena.paint(render,rigs,me,dt,reduced,initial)
}
function loop(t) {
  const dt=Math.min(.1,(t-lastFrame)*.001)
  lastFrame=t
  if(scene==='fight') paintFight(t,dt)
  else if(scene==='studio') {
    if(deadline) $('drawClock').textContent=Math.max(0,Math.ceil((deadline-Date.now())/1000))+'s'
    board.animate(t)
  } else if(scene==='search') {
    const seconds=Math.floor((t-searchStarted)/1000)
    $('waitingTime').textContent=[Math.floor(seconds/60),seconds%60].map(x=>String(x).padStart(2,'0')).join(':')
    if(socket?.readyState===WebSocket.OPEN) {
      $('searchInfo').textContent=auto?'No opponent yet. CPU joins in '+Math.max(0,8-seconds)+'s.':'Waiting for another player on this server…'
      if(auto&&seconds>=8&&!modal.open) solo()
    }
  }
  requestAnimationFrame(loop)
}
if(savedName) showNewPatch()
else {
  modal.addEventListener('close',showNewPatch,{once:true})
  playerName(true)
}
requestAnimationFrame(loop)

