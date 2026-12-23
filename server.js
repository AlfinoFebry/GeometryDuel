import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {WebSocketServer,WebSocket} from 'ws'
import {cleanDrawing,rig,template} from './public/ink.js'
import {tick,step,createFight} from './public/combat.js'
import {metrics} from './stats/metrics.js'
import {statsRoutes} from './stats/routes.js'

const files={
  '/fonts/anton.woff2':'@fontsource/anton/files/anton-latin-400-normal.woff2',
  '/fonts/caveat.woff2':'@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2',
  '/fonts/barlow.woff2':'@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2',
  '/fonts/nunito.woff2':'@fontsource-variable/nunito-sans/files/nunito-sans-latin-wght-normal.woff2'
}
const mime={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'}
async function serve(req,res) {
  const path=req.url.split('?')[0]
  if(path==='/healthz') {
    res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'})
    res.end('ink-duel ok\n')
    return
  }
  let target
  if(path==='/') target='public/index.html'
  else if(Object.hasOwn(files,path)) target='node_modules/'+files[path]
  else if(/^\/(art\/)?[\w-]+\.(?:css|html|png|svg|js)$/.test(path)) target='public'+path
  try {
    if(!target) throw new Error()
    const data=await readFile(new URL(target,import.meta.url))
    res.writeHead(200,{'Content-Type':mime[target.split('.').at(-1)],
      'Cache-Control':/png|woff2/.test(target)?'public,max-age=3600':'no-cache',
      'X-Content-Type-Options':'nosniff'})
    res.end(data)
  } catch {
    res.writeHead(404,{'Content-Type':'text/plain'})
    res.end('Not found')
  }
}

const send=(ws,data)=>{
  if(ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify(data))
}

export function duelServer({drawTime=90,bonusTime=45,statsFile=':memory:',password=process.env.STATS_PASSWORD,now=Date.now}={}) {
  const counts=metrics(statsFile,now)
  const report=statsRoutes(password,counts,()=>counts.snapshot(rooms,waiting),now)
  const server=createServer((req,res)=>{
    const path=req.url.split('?')[0]
    if(path==='/presence'||path==='/stats'||path.startsWith('/stats/')) {
      report(req,res,path).catch(()=>{
        if(!res.headersSent) res.writeHead(500)
        res.end()
      })
    } else serve(req,res)
  })
  const wss=new WebSocketServer({server,path:'/match',maxPayload:96*1024})
  let waiting=null
  const rooms=new Set()
  function draw(room,bonus) {
    room.phase='draw'
    room.bonus=bonus
    room.ready=[false,false]
    room.drafts=[[],[]]
    room.deadline=Date.now()+(bonus?bonusTime:drawTime)*1000
    room.sockets.forEach((ws,i)=>send(ws,{type:'draw',i,names:room.names,
      seconds:bonus?bonusTime:drawTime,bonus,base:room.base[i]}))
  }
  function start(room) {
    room.base=room.base.map((old,i)=>{
      const draft=room.drafts[i]
      if (room.bonus) return [...old,...draft]
      return draft.length?draft:template()
    })
    room.keys=[0,0]
    room.taps=[0,0]
    room.phase='play'
    room.state=createFight(room.base.map(d=>rig(d).stats),room.bonus?3:1,room.bonus?[1,1]:[0,0])
    room.sockets.forEach(ws=>send(ws,{type:'play',drawings:room.base,state:room.state}))
  }
  function drop(ws) {
    counts.leave(ws)
    if(waiting===ws) waiting=null
    const room=ws.room
    if(!room) return
    if(rooms.delete(room)) counts.match('abandoned')
    for(const peer of room.sockets) {
      counts.leave(peer)
      peer.room=null
      if(peer!==ws && room.phase!=='done') send(peer,{type:'left'})
    }
  }
  wss.on('connection',(ws,req)=>{
    if(req.headers.origin && req.headers.origin.split('://')[1]!==req.headers.host) {
      ws.close(1008);return
    }
    ws.alive=true
    ws.on('pong',()=>ws.alive=true)
    ws.on('close',()=>drop(ws))
    ws.on('error',()=>drop(ws))
    ws.on('message',raw=>{
      let msg
      try{msg=JSON.parse(raw.toString())}catch{return}
      if(!msg || typeof msg.type!=='string') return
      if(msg.type==='join' && !ws.room && waiting!==ws) {
        counts.join(ws,msg.visitor)
        ws.name=String(msg.name||'').replace(/[\x00-\x1f]/g,'').trim().slice(0,16)||'Player'
        if(!waiting || waiting.readyState!==WebSocket.OPEN) {
          waiting=ws
          send(ws,{type:'waiting'})
        } else {
          const room={sockets:[waiting,ws],names:[waiting.name,ws.name],base:[[],[]]}
          if(room.names[0]===room.names[1]) room.names[1]=ws.name==='Player 1'?'Player 2':ws.name+' (2)'
          ws.room=waiting.room=room
          ws.index=1
          waiting.index=0
          waiting=null
          rooms.add(room)
          counts.match('started')
          draw(room,false)
        }
        return
      }
      const room=ws.room, i=ws.index
      if(!room) return
      if(room.phase==='draw' && !room.ready[i] && (msg.type==='ready'||msg.type==='draft')) {
        room.drafts[i]=cleanDrawing(msg.entries,room.bonus?3:6,room.bonus)
        if(msg.type==='ready') {
          room.ready[i]=true
          send(room.sockets[1-i],{type:'locked'})
          if(room.ready.every(Boolean)) start(room)
        }
      }
      if(msg.type==='key' && room.phase==='play') {
        const next=(Number(msg.mask)||0)&127
        room.taps[i]|=next&~room.keys[i]
        room.keys[i]=next
      }
    })
  })
  let last=performance.now(),bank=0,count=0
  const timer=setInterval(()=>{
    const now=performance.now()
    bank+=Math.min(.2,(now-last)/1000)
    last=now
    while(bank>=step) {
      bank-=step
      count++
      for(const room of rooms) {
        if(room.phase==='draw') {
          if(Date.now()>=room.deadline) start(room)
          continue
        }
        const s=room.state
        tick(s,room.keys.map((mask,i)=>mask|room.taps[i]))
        room.taps=[0,0]
        if(s.phase==='upgrade'){draw(room,true);continue}
        if(count%2===0 || s.phase==='done' || s.events.length) {
          room.sockets.forEach(ws=>send(ws,{type:'frame',state:s}))
          s.events=[]
        }
        if(s.phase==='done') {
          room.phase='done'
          rooms.delete(room)
          room.sockets.forEach(ws=>counts.leave(ws))
          counts.match('completed')
        }
      }
    }
  },8)
  const ping=setInterval(()=>{
    counts.refresh()
    for(const ws of wss.clients) {
      if(!ws.alive) ws.terminate()
      else {ws.alive=false;ws.ping()}
    }
  },15000)
  server.on('close',()=>{
    clearInterval(timer)
    clearInterval(ping)
    wss.close(()=>counts.close())
  })
  return server
}

if(fileURLToPath(import.meta.url)===process.argv[1]) {
  const port=Number(process.env.PORT||4173)
  const host=process.env.HOST||'127.0.0.1'
  duelServer({statsFile:process.env.STATS_FILE||'ink-duel.sqlite'}).listen(port,host,()=>console.log('Ink Duel • http://'+host+':'+port))
}

