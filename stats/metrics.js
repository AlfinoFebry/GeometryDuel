import {DatabaseSync} from 'node:sqlite'
import {createHash,randomUUID} from 'node:crypto'

const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'})
const digest=id=>createHash('sha256').update(id).digest('hex')
export const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)
const blank={visitors:0,players:0,started:0,completed:0,abandoned:0}

export function metrics(file,now=Date.now) {
  const db=new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS browsers(
      id TEXT PRIMARY KEY, visited TEXT NOT NULL, played TEXT
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS daily(
      day TEXT PRIMARY KEY, visitors INTEGER DEFAULT 0, players INTEGER DEFAULT 0,
      started INTEGER DEFAULT 0, completed INTEGER DEFAULT 0, abandoned INTEGER DEFAULT 0
    ) WITHOUT ROWID;
  `)
  const find=db.prepare('SELECT visited,played FROM browsers WHERE id=?')
  const save=db.prepare(`INSERT INTO browsers VALUES(?,?,?)
    ON CONFLICT(id) DO UPDATE SET visited=excluded.visited, played=coalesce(excluded.played,browsers.played)`)
  const insert=db.prepare('INSERT OR IGNORE INTO daily(day) VALUES(?)')
  const visit=db.prepare('UPDATE daily SET visitors=visitors+?,players=players+? WHERE day=?')
  const events=Object.fromEntries(['started','completed','abandoned'].map(key=>
    [key,db.prepare('UPDATE daily SET '+key+'='+key+'+1 WHERE day=?')]))
  const history=db.prepare('SELECT * FROM daily WHERE day>=? ORDER BY day')
  let unique=db.prepare('SELECT count(*) AS n FROM browsers').get().n
  let day
  const tabs=new Map()
  const online=new Map()
  function record(id,active) {
    const key=digest(id)
    const old=find.get(key)
    const visiting=Number(old?.visited!==day)
    const playing=Number(active && old?.played!==day)
    if(!visiting&&!playing) return
    db.exec('BEGIN')
    try {
      save.run(key,day,active?day:null)
      visit.run(visiting,playing,day)
      db.exec('COMMIT')
      if(!old) unique++
    } catch(error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  function updateDay() {
    const time=now()
    const today=calendar.format(time)
    if(day===today) return
    insert.run(today)
    day=today
    for(const id of online.values()) record(id,true)
    for(const tab of tabs.values()) if(time-tab.last<60000) record(tab.id,tab.active)
  }
  function refresh() {
    const time=now()
    for(const [key,tab] of tabs) if(time-tab.last>=60000) tabs.delete(key)
    updateDay()
  }
  refresh()
  const firstDay=db.prepare('SELECT min(day) AS day FROM daily').get().day
  return {
    presence(id,tab,mode) {
      updateDay()
      if(mode==='away') {
        if(tabs.get(tab)?.id===id) tabs.delete(tab)
        return
      }
      const active=mode==='practice'
      const prev=tabs.get(tab)
      if(prev?.id!==id || prev.active!==active || now()-prev.last>=60000) record(id,active)
      tabs.set(tab,{id,active,last:now()})
    },
    join(ws,id) {
      updateDay()
      const visitor=validId(id)?id:randomUUID()
      online.set(ws,visitor)
      record(visitor,true)
    },
    leave(ws) { online.delete(ws) },
    match(event) {
      updateDay()
      events[event].run(day)
    },
    snapshot(rooms,waiting) {
      refresh()
      const active=new Set(online.values())
      const matched=new Set()
      for(const [socket,id] of online) if(socket!==waiting) matched.add(id)
      const visitors=new Set(active)
      const practice=new Set()
      for(const {id,active:playing} of tabs.values()) {
        visitors.add(id)
        if(playing) {active.add(id);practice.add(id)}
      }
      const drawing=[...rooms].filter(room=>room.phase==='draw').length
      const live={visitors:visitors.size,players:active.size,matched:matched.size,practice:practice.size,
        matches:rooms.size,drawing,fighting:rooms.size-drawing,waiting:Number(!!waiting)}
      const days=[]
      for(let i=29;i>=0;i--) {
        const date=new Date(Date.parse(day)-i*86400000).toISOString().slice(0,10)
        if(date>=firstDay) days.push(date)
      }
      const rows=new Map(history.all(days[0]).map(row=>[row.day,row]))
      return {live,unique,firstDay,days:days.map(day=>rows.get(day)||{day,...blank})}
    },
    refresh,
    close(){db.close()}
  }
}
