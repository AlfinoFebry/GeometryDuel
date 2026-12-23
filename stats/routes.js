import {readFileSync} from 'node:fs'
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {validId} from './metrics.js'

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const login=read('login.html')
const dashboard=read('dashboard.html')
const hash=text=>createHash('sha256').update(text).digest()
const ttl=8*60*60

export function statsRoutes(password,metrics,snapshot,now=Date.now) {
  const secret=password?.trim()?hash(password):null
  const sessions=new Map()
  const failures=[]
  return async function handle(req,res,path) {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','same-origin')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
    function reply(status,content='',type='text/plain') {
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
      res.end(content)
    }
    const {headers,method}=req
    if(method==='POST') {
      if(headers['sec-fetch-site'] && headers['sec-fetch-site']!=='same-origin') return reply(403)
      if(headers.origin && !['https://'+headers.host,'http://'+headers.host].includes(headers.origin)) return reply(403)
    }
    if(path==='/presence') {
      const [id,tab,mode]=(headers['x-ink-presence']||'').split('.')
      if(method!=='POST'||!validId(id)||!validId(tab)||!['visit','practice','away'].includes(mode)) return reply(400)
      metrics.presence(id,tab,mode)
      return reply(204)
    }
    if(!secret) return reply(503,'Server stats are disabled. Set STATS_PASSWORD on the server.')
    const time=now()
    for(const [id,end] of sessions) if(end<=time) sessions.delete(id)
    const token=headers.cookie?.match(/(?:^|;\s*)ink_stats=([a-f0-9]{64})(?:;|$)/)?.[1]
    const authorized=sessions.has(token)
    const secure=req.socket.encrypted||headers['x-forwarded-proto']==='https'
    function redirect(value) {
      res.setHeader('Set-Cookie','ink_stats='+value+'; HttpOnly; Path=/stats; SameSite=Strict; Max-Age='+
        (value?ttl:0)+(secure?'; Secure':''))
      res.setHeader('Location','/stats')
      reply(303)
    }
    function prompt(status=200,message='') {
      reply(status,login.replace('<!--error-->',message),'text/html')
    }
    if(method==='GET' && (path==='/stats'||path==='/stats/')) {
      if(!authorized) return prompt()
      return reply(200,dashboard,'text/html')
    }
    if(method==='GET' && path==='/stats/data') {
      if(!authorized) return reply(401)
      return reply(200,JSON.stringify(snapshot()),'application/json')
    }
    if(method==='POST' && path==='/stats/logout') {
      sessions.delete(token)
      return redirect('')
    }
    if(method!=='POST'||path!=='/stats/login') return reply(404)
    if(!headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return reply(415)
    let body=''
    req.setEncoding('utf8')
    for await(const chunk of req) {
      if(body.length+chunk.length>2048) return reply(413)
      body+=chunk
    }
    // A single shared password behind a proxy. Do not trust forwarded IPs.
    const attempt=now()
    while(failures.length && failures[0]<=attempt-60000) failures.shift()
    if(failures.length>=10) {
      res.setHeader('Retry-After','60')
      return prompt(429,'Too many attempts. Try again in a minute.')
    }
    if(!timingSafeEqual(hash(new URLSearchParams(body).get('password')||''),secret)) {
      failures.push(attempt)
      return prompt(401,'Incorrect password. Please try again.')
    }
    const next=randomBytes(32).toString('hex')
    sessions.delete(token)
    if(sessions.size>=32) sessions.delete(sessions.keys().next().value)
    sessions.set(next,attempt+ttl*1000)
    redirect(next)
  }
}
