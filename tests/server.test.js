import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {duelServer} from '../server.js'
import {template} from '../public/ink.js'

async function setup(t) {
  const server=duelServer({drawTime:.45,bonusTime:.4})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='127.0.0.1:'+server.address().port
  const clients=[]
  t.after(async()=>{
    for(const ws of clients) ws.terminate()
    await new Promise(resolve=>server.close(resolve))
  })
  async function join() {
    const ws=new WebSocket('ws://'+url+'/match')
    clients.push(ws)
    const events=[]
    ws.on('message',raw=>events.push(JSON.parse(raw)))
    await once(ws,'open')
    const send=(type,data={})=>ws.send(JSON.stringify({type,...data}))
    send('join',{name:'Player 1'})
    const wait=async type=>{
      const signal=AbortSignal.timeout(2500)
      while(!events.some(e=>e.type===type)) await once(ws,'message',{signal})
      return events.find(e=>e.type===type)
    }
    return {ws,send,wait,events}
  }
  return {url,join}
}

test('only game files and bundled fonts are served',async t=>{
  const {url}=await setup(t)
  const health=await fetch('http://'+url+'/healthz')
  assert.equal(health.status,200)
  assert.equal(await health.text(),'ink-duel ok\n')
  for(const path of ['/','/art/ink-duel.png','/fonts/barlow.woff2','/ink.js']){
    const r=await fetch('http://'+url+path)
    assert.equal(r.status,200,path)
    assert.ok((await r.arrayBuffer()).byteLength>500)
  }
  for(const path of ['/server.js','/package.json','/tests/game.test.js','/node_modules/ws/package.json',
    '/.env','/Dockerfile','/compose.yaml','/deploy/inkduel.alfino.dev.conf']){
    assert.equal((await fetch('http://'+url+path)).status,404,path)
  }
})

test('the server locks a ready player, preserves the other draft at timeout and caps ink',async t=>{
  const {join}=await setup(t)
  const a=await join()
  await a.wait('waiting')
  const b=await join()
  const [drawA,drawB]=await Promise.all([a.wait('draw'),b.wait('draw')])
  assert.equal(drawA.i,0)
  assert.equal(drawB.i,1)
  assert.notEqual(drawA.names[0],drawA.names[1])
  const body=template()
  a.send('ready',{entries:[...body,...body],hp:50000})
  await b.wait('locked')
  a.send('ready',{entries:body})
  b.send('draft',{entries:body.slice(0,3)})
  assert.ok(!b.events.some(e=>e.drawings))
  const [aPlay,bPlay]=await Promise.all([a.wait('play'),b.wait('play')])
  assert.deepEqual(aPlay.drawings,bPlay.drawings)
  assert.equal(aPlay.drawings[0].length,6)
  assert.equal(aPlay.drawings[1].length,3)
  assert.ok(bPlay.state.players[0].hp<=132)
  assert.ok(bPlay.state.players[1].hp<120)
  b.ws.close()
  await a.wait('left')
})

test('two independent duels can draw at once, blank players get playable sketches',async t=>{
  const {join}=await setup(t)
  const [a,b,c,d]=[await join(),await join(),await join(),await join()]
  for(const client of [a,b,c,d]) await client.wait('draw')
  a.ws.close()
  await b.wait('left')
  c.ws.send('invalid json')
  c.send('ready',{entries:['invalid']})
  d.send('ready',{entries:[]})
  const started=await d.wait('play')
  assert.equal(started.drawings[0].length,4)
  assert.equal(started.drawings[1].length,4)
  assert.equal(started.state.phase,'intro')
})

