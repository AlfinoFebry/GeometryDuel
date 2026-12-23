import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import {duelServer} from '../server.js'
import {metrics} from '../stats/metrics.js'

const a='a'.repeat(32),b='b'.repeat(32)
const password=randomBytes(24).toString('hex')
async function app(t,options={}) {
  const server=duelServer({password,...options}).listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  const clients=[]
  t.after(async()=>{
    clients.forEach(ws=>ws.terminate())
    await new Promise(r=>server.close(r))
  })
  const request=(path,opts={})=>fetch(url+path,{redirect:'manual',...opts})
  const login=value=>request('/stats/login',{method:'POST',body:new URLSearchParams({password:value}),headers:{'X-Forwarded-Proto':'https'}})
  async function connect(id) {
    const ws=new WebSocket(url.replace('http:','ws:')+'/match')
    clients.push(ws)
    await once(ws,'open')
    ws.send(JSON.stringify({type:'join',visitor:id,name:'Private name'}))
    await once(ws,'message')
    return ws
  }
  return {request,login,connect}
}
test('dashboard stays closed without a password and the public game remains available',async t=>{
  const {request}=await app(t,{password:''})
  for(const path of ['/stats','/stats/data','/stats/login']) assert.equal((await request(path)).status,503)
  assert.equal((await request('/')).status,200)
})
test('stats require a session, limit failed attempts and reject expired or revoked sessions',async t=>{
  let time=Date.now()
  const {request,login}=await app(t,{now:()=>time})
  const page=await (await request('/stats')).text()
  assert.match(page,/Admin password/)
  assert.ok(!page.includes(password) && !page.includes('Live matches'))
  assert.equal((await request('/stats/data')).status,401)
  assert.equal((await request('/stats/dashboard.html')).status,404)
  assert.equal((await request('/stats/login',{method:'POST',headers:{origin:'https://example.org'}})).status,403)
  for(let i=0;i<10;i++) assert.equal((await login('wrong')).status,401)
  assert.equal((await login(password)).status,429)
  time+=61000
  const response=await login(password)
  assert.equal(response.status,303)
  const session=response.headers.get('set-cookie')
  assert.match(session,/HttpOnly; Path=\/stats; SameSite=Strict; Max-Age=28800; Secure/)
  const headers={cookie:session.split(';')[0]}
  assert.match(await (await request('/stats/',{headers})).text(),/Live matches/)
  assert.equal((await request('/stats/data',{headers})).headers.get('cache-control'),'no-store')
  await request('/stats/logout',{method:'POST',headers})
  assert.equal((await request('/stats/data',{headers})).status,401)
  headers.cookie=(await login(password)).headers.get('set-cookie').split(';')[0]
  time+=28800000
  assert.equal((await request('/stats/data',{headers})).status,401)
})
test('one player per browser across tabs, practice, matchmaking, room transitions and disconnect',async t=>{
  let time=Date.now()
  const {request,login,connect}=await app(t,{now:()=>time})
  const cookie=(await login(password)).headers.get('set-cookie').split(';')[0]
  const read=async()=> (await request('/stats/data',{headers:{cookie}})).json()
  const pulse=(tab,mode)=>request('/presence',{method:'POST',headers:{'X-Ink-Presence':[a,tab,mode].join('.')}})
  assert.equal((await pulse(a,'fake')).status,400)
  await pulse(a,'visit')
  await pulse(b,'visit')
  assert.equal((await read()).live.visitors,1)
  assert.equal((await read()).live.players,0)
  await pulse(a,'practice')
  assert.equal((await read()).live.practice,1)
  const first=await connect(a)
  assert.equal((await read()).live.waiting,1)
  assert.equal((await read()).live.players,1)
  const second=await connect(b)
  const stats=await read()
  assert.equal(stats.live.matches,1)
  assert.equal(stats.live.matched,2)
  assert.equal(stats.live.drawing,1)
  assert.equal(stats.days.at(-1).players,2)
  assert.equal(stats.days.at(-1).visitors,2)
  assert.equal(stats.days.at(-1).started,1)
  assert.ok(!JSON.stringify(stats).includes('Private name'))
  first.send(JSON.stringify({type:'ready',entries:[]}))
  second.send(JSON.stringify({type:'ready',entries:[]}))
  for(let n=0;n<50 && !(await read()).live.fighting;n++) await new Promise(r=>setTimeout(r,10))
  assert.equal((await read()).live.fighting,1)
  second.close()
  await once(second,'close')
  first.close()
  await once(first,'close')
  const after=await read()
  assert.equal(after.live.matches,0)
  assert.equal(after.days.at(-1).abandoned,1)
  assert.equal(after.live.players,1)
  await pulse(a,'away')
  assert.equal((await read()).live.players,0)
  time+=60000
  assert.equal((await read()).live.visitors,0)
})
test('Jakarta midnight, zero-filled days, completed matches and persistent browser deduplication',t=>{
  const dir=mkdtempSync(join(tmpdir(),'ink-stats-'))
  const path=join(dir,'test.sqlite')
  let time=Date.parse('2026-04-07T16:59:55Z')
  let db=metrics(path,()=>time)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  const read=()=>db.snapshot(new Set(),null)
  db.presence(a,b,'practice')
  db.match('started')
  db.match('completed')
  assert.equal(read().days.at(-1).day,'2026-04-07')
  db.close()
  db=metrics(path,()=>time)
  db.presence(a,a,'practice')
  assert.equal(read().days.at(-1).completed,1)
  assert.equal(read().days.at(-1).visitors,1)
  time+=10000
  assert.equal(read().days.at(-1).day,'2026-04-08')
  assert.equal(read().days.at(-1).players,1)
  time+=86400000*2
  db.presence(a,b,'visit')
  assert.deepEqual(read().days.map(d=>d.visitors),[1,1,0,1])
  assert.equal(read().unique,1)
})
