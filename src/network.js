import {Peer} from 'peerjs'
import {room,view,join,advance,act} from './game.js'
const storage='moonwolf-v1'
const prefix='bl-werewolf-v1-'
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
export function connect({update,status,notice,exit}) {
  let peer,conn,session,host,timer,retry,watch,lastPong,ready=false,tries=0
  const clients=new Map()
  function store() {
    try {sessionStorage.setItem(storage,JSON.stringify(session))} catch {}
  }
  function close(reason='',notify=false) {
    if(notify && host) for(const c of clients.values()) c.send({error:'房主已解散房间'})
    if(notify && conn?.open) conn.send({leave:true})
    clearTimeout(timer);clearTimeout(retry);clearInterval(watch)
    const old=peer
    session=host=peer=conn=null;ready=false;tries=0;clients.clear()
    try {sessionStorage.removeItem(storage)} catch {}
    setTimeout(()=>old?.destroy(),180)
    exit(reason)
  }
  function broadcast() {
    clearTimeout(timer)
    if(host.end) timer=setTimeout(expire,Math.max(host.end-Date.now(),0))
    store()
    update(view(host,host.players[0]))
    for(const p of host.players.slice(1)) {
      const c=clients.get(p.key)
      if(c?.open) c.send({state:view(host,p)})
    }
  }
  function expire() {
    if(!host?.end || host.end>Date.now()) return
    advance(host)
    broadcast()
  }
  function remove(id) {
    const p=host.players.find(t=>t.id===id)
    if(!p || p.id===1 || host.phase!=='lobby') return
    const c=clients.get(p.key)
    clients.delete(p.key)
    if(c?.open) { c.send({error:'已离开房间'}); setTimeout(()=>c.close(),200) }
    host.players=host.players.filter(t=>t!==p)
    broadcast()
  }
  function incoming(c) {
    // Connections outlive a match. Only the seat key survives a fresh deal.
    let key
    const currentPlayer=()=>host?.players.find(p=>p.key===key)
    const reject=error=>{if(c.open)c.send({error});setTimeout(()=>c.close(),250)}
    const timeout=setTimeout(()=>{if(!key)c.close()},10000)
    c.on('data',m=>{
      if(!host || !m) return
      if(!key) {
        if(typeof m.key!=='string'|| !/^[0-9a-f]{32}$/.test(m.key) || m.key===session.key) return reject('无效的入座请求')
        try {key=join(host,m.key,m.name).key} catch(e){return reject(e.message)}
        const prev=clients.get(key)
        clients.set(key,c);prev?.close()
        clearTimeout(timeout)
        broadcast()
        return
      }
      if(clients.get(key)!==c) return
      if(m.ping) {c.send({pong:Date.now()});return}
      const p=currentPlayer()
      if(!p)return reject('座位已释放，请重新加入房间')
      if(m.leave) {
        if(host.phase==='lobby') remove(p.id)
        else c.close()
        return
      }
      expire()
      if(act(host,p,m)) broadcast()
      else c.send({state:view(host,p),warning:'操作无效或该阶段已结束'})
    })
    const offline=()=>{
      if(!host || !key || clients.get(key)!==c) return
      clients.delete(key)
      const p=currentPlayer()
      if(p){p.online=false;broadcast()}
    }
    c.on('close',offline);c.on('error',offline)
  }
  function retryLater() {
    if(!session || retry) return
    status(ready?'连接中断，正在重连…':'正在连接房间…')
    retry=setTimeout(()=>{retry=null;open()},1800)
  }
  function open() {
    const old=peer
    peer=conn=null;old?.destroy()
    clearInterval(watch)
    if(!session) return
    tries++
    if(!ready && tries>3) return close('连接失败，请检查房间号和网络后重试')
    const local=peer=new Peer(host?prefix+session.code:undefined,{secure:true,debug:0})
    let opened=false
    lastPong=Date.now()
    watch=setInterval(()=>{
      if(peer!==local)return
      if(!opened && Date.now()-lastPong>12000) retryLater()
      if(!host && opened) {
        if(Date.now()-lastPong>14000) retryLater()
        else if(conn?.open) conn.send({ping:true})
      }
    },4000)
    local.on('error',e=>{
      if(peer!==local) return
      if(e.type==='unavailable-id' && host && !ready) {
        session.code=host.code=makeCode()
      }
      if(host && opened) return
      if(e.type==='peer-unavailable' && !ready && tries>=2) return close('未找到房间，请确认房间号和房主网络')
      retryLater()
    })
    local.on('disconnected',async()=>{
      if(peer!==local)return
      if(!opened) return retryLater()
      while(peer===local && local.disconnected && !local.destroyed) {
        if(host) status('正在恢复入房通道…')
        await delay(2200)
        if(peer===local && local.disconnected && !local.destroyed) {
          try {local.reconnect()} catch {}
        }
      }
    })
    local.on('connection',c=>{if(peer===local && host)incoming(c);else c.close()})
    local.on('open',()=>{
      if(local!==peer)return
      opened=true
      if(host) {
        ready=true;tries=0;status('');expire();broadcast()
        return
      }
      if(conn?.open) return
      const channel=conn=local.connect(prefix+session.code,{reliable:true,serialization:'json'})
      channel.on('open',()=>channel.send({key:session.key,name:session.name}))
      channel.on('data',m=>{
        if(channel!==conn || !m)return
        lastPong=Date.now()
        if(m.error)return close(m.error)
        if(m.warning)notice(m.warning)
        if(m.state) {
          ready=true;tries=0;store();status('');update(m.state)
        }
      })
      const lost=()=>{if(channel===conn)retryLater()}
      channel.on('close',lost);channel.on('error',lost)
    })
  }
  function makeCode(){return String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) expire()})
  window.addEventListener('pagehide',e=>{if(!e.persisted)peer?.destroy()})
  return {
    resume(code){
      try {session=JSON.parse(sessionStorage.getItem(storage))} catch {}
      if(!session || (code && code!==session.code)) {session=null;return false}
      ready=true
      if(session.host) {
        host=session.host
        host.muted??=[]
        host.hunted??=[]
        host.announcements??=[]
        host.shots??=[]
        // An in-progress game saved by the original single-role version.
        if(host.save!==undefined && !host.poisoned) {
          host.protected=host.guard?[host.guard]:[]
          host.poisoned=host.toxin?[host.toxin]:[]
          for(const p of host.players) {
            if(p.role==='witch')Object.assign(p,{save:host.save,poison:host.poison})
            if(p.role==='guard')p.lastGuard=host.lastGuard
          }
          if(host.phase==='shotResult')host.shooter=0
        }
        for(const p of host.players) p.online=p.id===1
        expire();broadcast()
      }
      status('正在恢复房间…');open();return true
    },
    create(config,name) {
      const code=makeCode(),key=token()
      host=room(code,config,key,name)
      session={code,key,host}
      status('正在创建房间…');open()
    },
    join(code,name){session={code,key:token(),name};status('正在加入房间…');open()},
    send(a) {
      if(host) {
        expire()
        if(a.type==='kick')return remove(a.id)
        if(act(host,host.players[0],a))broadcast()
        else notice('操作无效，请检查当前阶段和在线人数')
      } else if(conn?.open) conn.send(a)
      else notice('正在恢复连接，请稍后重试')
    },
    leave(){close('',true)}
  }
}
