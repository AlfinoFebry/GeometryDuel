import {ranged} from './combat.js'

const icons={
  swords:'M3 3l4 1 12 12-3 3L4 7z M14 20l6-6 M17.5 17.5l4 4 M14 7l3-3 4-1-1 4-3 3 M7 14l-3 3 3 3 3-3 M3 14l7 7 M3 21l3.5-3.5',
  pencil:'M3 21l5-1L21 7q2-2 0-4t-4 0L4 16z M14 6l4 4 M4 16l4 4',
  bot:'M5 7h14q2 0 2 3v8q0 2-2 2H5q-2 0-2-2v-8q0-3 2-3ZM12 7V3H9 M8 12v3 M16 12v3 M1 12v3 M23 12v3',
  book:'M12 21q-3-3-10-2V4q6-1 10 2 4-3 10-2v15q-6-1-10 2ZM12 6v15',
  notes:'M4 3h11l5 5v13H4z M14 3v6h6 M8 9h2 M8 13h8 M8 17h6',
  sound:'M2 9h4l6-5v16l-6-5H2z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute:'M2 9h4l6-5v16l-6-5H2z M16 9l6 6 M22 9l-6 6',
  gear:'M10 2h4l.7 2.6 2 .9L19 4l3 4-2 1.9v4.2L22 16l-3 4-2.3-1.5-2 .9L14 22h-4l-.7-2.6-2-.9L5 20l-3-4 2-1.9V9.9L2 8l3-4 2.3 1.5 2-.9Z M15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0',
  expand:'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  contract:'M4 9h5V4 M15 4v5h5 M20 15h-5v5 M9 20v-5H4',
  check:'M3 13l6 6L22 5',close:'M5 5l14 14M5 19L19 5',
  pause:'M7 4h2v16H7z M15 4h2v16h-2z',play:'M6 3l15 9-15 9z',
  undo:'M9 5L3 11l6 6M3 11h12q6 0 6 6v2',
  redo:'M15 5l6 6-6 6M21 11H9q-6 0-6 6v2',
  bin:'M3 6h18 M9 6V3h6v3 M5 6l1.5 15h11L19 6 M10 10v7 M14 10v7',
  eye:'M1 12q10-16 22 0Q12 28 1 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  figure:'M15 4a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M12 7v8l-5 7 M12 15l5 7 M4 13l8-4 8 4',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.1',
  help:'M7 8a5 5 0 0 1 10 0c0 4-5 3-5 7M12 20v.2',
  back:'M21 12H3M11 4l-8 8 8 8',next:'M3 12h18M13 4l8 8-8 8',up:'M12 21V3M4 11l8-8 8 8',
  heart:'M12 21L3 12C-3 5 7 0 12 7c5-7 15-2 9 5Z'
}
export const $=id=>document.getElementById(id)
export const icon=name=>'<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg></i>'
export function prepareUI() {
  document.querySelectorAll('i[data-icon]').forEach(e=>e.outerHTML=icon(e.dataset.icon))
  // Generate one dry brush mask and one fine grain sheet, shared across controls.
  const brush=document.createElement('canvas'), c=brush.getContext('2d')
  let seed=3853
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  brush.width=800;brush.height=160
  c.lineCap='round'
  for(let j=0;j<620;j++) {
    const y=6+rnd()*147
    const edge=Math.max(0,(Math.abs(80-y)-56)/18)
    const x=14+(150-y)*.32+rnd()**2*56-10*rnd()+edge*rnd()*129
    c.lineWidth=1+rnd()*4
    c.globalAlpha=.6+rnd()*.4
    c.beginPath()
    c.moveTo(x,y+1)
    c.quadraticCurveTo(330,y-9*rnd(),788-y*.32-rnd()**3*44-edge*rnd()*190,y+rnd()*3-2)
    c.stroke()
  }
  c.lineWidth=1.5
  for(let j=0;j<140;j++){
    const x=rnd()>.5?rnd()*79:727+rnd()*56, y=rnd()*153
    c.beginPath();c.moveTo(x,y);c.lineTo(x+14*rnd(),y-1);c.stroke()
  }
  const style=document.documentElement.style
  style.setProperty('--swatch','url('+brush.toDataURL()+')')
  brush.width=brush.height=180
  const paper=c.createImageData(180,180)
  for(let i=0;i<paper.data.length;i+=4) paper.data[i+3]=rnd()**3*14
  c.putImageData(paper,0,0)
  style.setProperty('--paper','url('+brush.toDataURL()+')')
  // Speckle the margins of the title sheet, leaving controls and faces clear.
  function corners(){
    const canvas=$('specks'), ctx=canvas.getContext('2d')
    const w=canvas.width=innerWidth*2,h=canvas.height=innerHeight*2
    seed=2552
    for(let side=0;side<2;side++) {
      ctx.save()
      if(side) {ctx.translate(w,0);ctx.scale(-1,1)}
      ctx.fillStyle=side?'#d92319':'#101013'
      const size=Math.min(w,h)/900
      for(let i=0;i<108;i++) {
        const x=(rnd()**3*195-9)*size,y=h-(rnd()**2*120-x/size*.18)*size
        const r=(rnd()**5*9+.7)*size*(1.3-Math.min(1,x/size/150))
        ctx.beginPath();ctx.ellipse(x,y,r*1.3,r,-.62,0,Math.PI*2);ctx.fill()
      }
      ctx.restore()
    }
  }
  corners()
  window.addEventListener('resize',corners)
}

export const bindings=[['A D','Move'],['W','Jump'],['Space','Dash'],['J','Punch'],['K','Power'],['L','Guard']]
export const keysHtml=bindings.map(([keys,label])=>'<span class="binding">'+keys.split(' ').map(k=>'<kbd>'+k+'</kbd>').join('')+' '+label+'</span>').join('')
export function hud(names,me) {
  for(let i=0;i<2;i++) {
    const el=$('hud'+i)
    el.innerHTML='<div class="title"><span></span><div class="medals"><i></i><i></i></div></div><div class="bar"><div></div></div><div class="subHud"><span></span><div class="poise"><div></div></div></div>'
    el.querySelector('span').textContent=names[i]+(i===me?' • You':'')
    const ammo=document.createElement('div')
    ammo.className='ammo'
    ammo.hidden=true
    el.append(ammo)
  }
}

export function updateHud(state) {
  $('clock').textContent=Math.ceil(state.time)
  $('roundNumber').textContent=state.overtime?'Overtime':'Round '+state.round
  for(const [i,p] of state.players.entries()) {
    const el=$('hud'+i)
    el.querySelector('.bar div').style.width=100*p.hp/p.stats.hp+'%'
    el.querySelector('.poise div').style.width=p.poise+'%'
    el.querySelectorAll('.medals i').forEach((e,j)=>e.classList.toggle('won',state.wins[i]>j))
    el.querySelector('.subHud span').textContent=p.hp+' HP · '+p.stats.weapon
    const supply=ranged[p.stats.weapon], ammo=el.querySelector('.ammo')
    ammo.hidden=!supply
    if(supply) {
      const {capacity,reload}=supply
      const count=p.ammo??capacity
      const text=p.reload?'Reload '+(Math.ceil(p.reload*10)/10).toFixed(1)+'s':count+' / '+capacity
      if(ammo.dataset.label!==text) {
        ammo.dataset.label=text
        ammo.innerHTML='<div>'+('<i></i>'.repeat(capacity))+'</div><span>'+text+'</span>'
        ammo.querySelectorAll('i').forEach((pip,j)=>{
          pip.style.setProperty('--fill',(p.reload?1-p.reload/reload:Number(j<count))*100+'%')
        })
      }
    }
  }
}

let timeout
export function toast(message) {
  clearTimeout(timeout)
  $('toast').textContent=message
  $('toast').hidden=false
  timeout=setTimeout(()=>$('toast').hidden=true,2600)
}

