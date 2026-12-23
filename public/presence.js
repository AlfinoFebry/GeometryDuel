import {readSetting,saveSetting} from './storage.js'

function id() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
}
const cached=readSetting('inkVisitor')
export const visitor=/^[a-f0-9]{32}$/.test(cached)?cached:id()
if(visitor!==cached) saveSetting('inkVisitor',visitor)
const tab=id()
let practice=false

function send(mode) {
  fetch('/presence',{method:'POST',keepalive:true,headers:{
    'X-Ink-Presence':[visitor,tab,mode].join('.')
  }}).catch(()=>{}) // Presence must never interrupt gameplay.
}
function pulse() {
  if(!document.hidden) send(practice?'practice':'visit')
}
export function notifyPresence(isPractice) {
  if(isPractice===practice) return
  practice=isPractice
  pulse()
}
document.addEventListener('visibilitychange',()=>document.hidden?send('away'):pulse())
window.addEventListener('pagehide',()=>send('away'))
window.addEventListener('pageshow',pulse)
setInterval(pulse,20000)
