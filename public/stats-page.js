const $=id=>document.getElementById(id)
const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Jakarta'})
const number=n=>n.toLocaleString('en-US')
const label=day=>date.format(new Date(day))
let data,days=[]
const chart=$('chart')

function plot() {
  const width=chart.clientWidth
  if(!days.length || !width) return
  const max=Math.max(2,...days.map(d=>d.visitors))
  const top=Math.ceil(max/2)*2
  const left=12+String(top).length*8,step=(width-left)/days.length
  const bar=Math.min(26,step*.34)
  const svg=[]
  for(const n of [0,1,2]) {
    const y=152-70*n
    svg.push(`<text x="${left-8}" y="${y+4}" text-anchor="end">${top*n/2}</text>
      <line x1="${left}" y1="${y}" x2="${width}" y2="${y}"/>`)
  }
  const every=Math.max(1,Math.ceil(54/step))
  days.forEach((day,i)=>{
    const x=left+step*(i+.5)
    for(const key of ['visitors','players']) {
      const h=140*day[key]/top
      const offset=key==='visitors'?-bar-1:1
      svg.push(`<rect class="${key}" x="${x+offset}" y="${152-h}" width="${bar}" height="${h}">
        <title>${label(day.day)} · ${day[key]} ${day[key]===1?key.slice(0,-1):key}</title></rect>`)
    }
    if((days.length-1-i)%every===0) {
      const pos=Math.max(left+18,Math.min(x,width-21))
      svg.push(`<text x="${pos}" y="176" text-anchor="middle">${label(day.day)}</text>`)
    }
  })
  if(!days.some(d=>d.visitors)) svg.push(`<text x="${width/2}" y="62" text-anchor="middle">No visits in this period</text>`)
  chart.innerHTML=svg.join('')
}

function historyView() {
  if(!data) return
  days=data.days.slice(-Number($('range').value))
  $('rows').replaceChildren()
  for(const day of [...days].reverse()) {
    const tr=$('rows').insertRow()
    const heading=document.createElement('th')
    heading.scope='row'
    heading.textContent=label(day.day)
    tr.append(heading)
    for(const key of ['visitors','players','started','completed','abandoned']) {
      tr.insertCell().textContent=number(day[key])
    }
  }
  plot()
}

function render() {
  const {live,unique,firstDay}=data
  const today=data.days.at(-1)
  $('report').hidden=false
  $('active').textContent=number(live.players)
  $('matches').textContent=number(live.matches)
  $('online').textContent=number(live.visitors)
  $('modes').textContent=number(live.matched)+' matched · '+live.waiting+' waiting · '+number(live.practice)+' in practice'
  $('phases').textContent=number(live.drawing)+' drawing · '+number(live.fighting)+' fighting'
  $('lobby').textContent=number(live.visitors-live.players)+' in menus'
  $('date').textContent=label(today.day)+' · WIB'
  for(const key of ['players','visitors','started','completed','abandoned']) $(key).textContent=number(today[key])
  $('unique').textContent=number(unique)+' unique visitor'+(unique===1?'':'s')+' since '+label(firstDay)+' '+firstDay.slice(0,4)
  historyView()
}

let pending=false
async function refresh() {
  if(document.hidden||pending) return
  pending=true
  try {
    const response=await fetch('/stats/data',{cache:'no-store',signal:AbortSignal.timeout(8000)})
    if([401,503].includes(response.status)) {
      $('report').hidden=true
      location.replace('/stats')
      return
    }
    if(!response.ok) throw new Error()
    data=await response.json()
    render()
    $('error').textContent=''
    $('status').textContent=clock.format(new Date())+' WIB'
    $('status').className='liveNow'
  } catch {
    $('error').textContent='Could not refresh the stats. Retrying automatically.'
    $('status').textContent='Offline'
    $('status').className=''
  } finally {pending=false}
}
$('range').onchange=historyView
new ResizeObserver(plot).observe(chart)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()})
setInterval(refresh,10000)
refresh()
