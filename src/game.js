export const names = {wolf:'狼人', villager:'平民', seer:'预言家', witch:'女巫', hunter:'猎人', guard:'守卫'}
export const gods = ['seer','witch','hunter','guard']
export const roles = Object.keys(names)
export function count(c,role) {
  if(role==='wolf')return c.wolves
  if(role==='villager')return c.villagers
  return c.gods.filter(g=>g===role).length
}
export const allocated=c=>c.wolves+c.villagers+c.gods.length
export function adjust(c,key,by) {
  if(![1,-1].includes(by))return c
  if(key==='total')return c.total+by>=5 && c.total+by<=18?{...c,total:c.total+by}:c
  if(!roles.includes(key) || count(c,key)+by<0 || count(c,key)+by>18)return c
  if(key==='wolf')return {...c,wolves:c.wolves+by}
  if(key==='villager')return {...c,villagers:c.villagers+by}
  const cards=[...c.gods]
  if(by>0)cards.push(key)
  else cards.splice(cards.indexOf(key),1)
  return {...c,gods:cards}
}
export function preset(total) {
  const wolves = Math.floor(total/3)
  const count = total < 6 ? 1 : total < 9 ? 2 : total < 12 ? 3 : 4
  return {total,wolves,gods:gods.slice(0,count),villagers:total-wolves-count}
}
export function valid(c) {
  return !!c && Array.isArray(c.gods) && [c.total,c.wolves,c.villagers].every(Number.isInteger) && c.total>=5 && c.total<=18
    && c.wolves>=1 && c.wolves<c.total && c.villagers>=0
    && c.gods.every(g=>gods.includes(g)) && allocated(c)===c.total
    && [30,60,90,120].includes(c.speech) && [20,30,45,60].includes(c.time)
    && ['edge','all'].includes(c.win)
}
export function room(code,config,key,name) {
  if (!valid(config)) throw Error('请检查人数和阵营配置')
  return {code,config,phase:'lobby',seq:0,players:[player(1,key,name)],log:[],day:0,end:0}
}
function clean(name) { return typeof name==='string'? Array.from(name.replace(/[\p{C}]/gu,'').trim()).slice(0,10).join(''):'' }
function player(id,key,name) {
  return {id,key,name:clean(name)||id+'号玩家',alive:true,online:true,checks:[]}
}
export function join(r,key,name) {
  const old=r.players.find(p=>p.key===key)
  if(old) { old.online=true; return old }
  if(r.phase!=='lobby') throw Error('对局已开始，无法中途加入')
  if(r.players.length>=r.config.total) throw Error('房间已满')
  let id=2
  while(find(r,id)) id++
  const p=player(id,key,name)
  r.players.push(p)
  r.players.sort((a,b)=>a.id-b.id)
  return p
}
const find=(r,id)=>r.players.find(p=>p.id===id)
const living=r=>r.players.filter(p=>p.alive)
const ids=ps=>ps.map(p=>p.id)
const seats=ns=>ns.map(n=>n+'号').join('、')
const record=(r,text,privateLog=false)=>r.log.push({day:r.day,text,privateLog})
function enter(r,phase,seconds=0) {
  r.phase=phase
  r.seq++
  r.end=seconds?Date.now()+seconds*1000:0
  r.moves={}
}
function random(n) {return Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*n)}
function start(r) {
  const c=r.config
  if(r.players.length!==c.total || !r.players.every(p=>p.online)) return false
  const deck=roles.flatMap(role=>Array(count(c,role)).fill(role))
  for(const p of r.players) {
    p.role=deck.splice(random(deck.length),1)[0]
    if(p.role==='witch')Object.assign(p,{save:true,poison:true})
    if(p.role==='guard')p.lastGuard=0
  }
  Object.assign(r,{day:1,log:[],dead:[],tied:[],winner:'',result:null})
  enter(r,'deal',20)
  return true
}
function night(r) {
  r.tied=[]; r.dead=[]; r.result=null
  r.kill=0; r.protected=[]; r.poisoned=[]
  r.saved=false
  enter(r,'night',r.config.time)
}
function winner(r) {
  const ps=living(r)
  if(!ps.some(p=>p.role==='wolf')) return '好人'
  if(ps.every(p=>p.role==='wolf')) return '狼人'
  if(r.config.win==='edge' && ((r.config.villagers && !ps.some(p=>p.role==='villager')) ||
     (r.config.gods.length && !ps.some(p=>gods.includes(p.role))))) return '狼人'
  return ''
}
function continueAfter(r) {
  r.winner=winner(r)
  if(r.winner) { enter(r,'over'); return }
  if(r.after==='dawn') {
    const order=ids(living(r)), i=random(order.length)
    speak(r,order.slice(i).concat(order.slice(0,i)))
  } else if(r.tied.length) speak(r,[...r.tied])
  else { r.day++; night(r) }
}
function eliminate(r,dead,after) {
  r.after=after
  r.dead=dead
  for(const id of dead) find(r,id).alive=false
  r.shooter=dead.find(id=>find(r,id).role==='hunter' && !r.poisoned.includes(id)) || 0
  enter(r,after,8)
}
function dawn(r) {
  const dead=new Set(r.poisoned)
  if(r.kill && !r.saved && !r.protected.includes(r.kill)) dead.add(r.kill)
  record(r,dead.size?'昨夜出局：'+seats([...dead]):'昨夜平安无事')
  eliminate(r,[...dead],'dawn')
}
function speak(r,order) {
  r.order=order
  enter(r,'talk',r.config.speech)
}
function leaders(moves) {
  const counts={}
  for(const id of moves) if(id) counts[id]=(counts[id]||0)+1
  const max=Math.max(...Object.values(counts))
  return Object.keys(counts).map(Number).filter(id=>counts[id]===max)
}
function tally(r) {
  const votes=actors(r).map(p=>[p.id,r.moves[p.id]||0])
  const lead=leaders(votes.map(v=>v[1]))
  const runoff=!!r.tied.length
  r.tied=!runoff && lead.length>1 && lead.length<living(r).length ? lead:[]
  const out=lead.length===1?lead:[]
  const text=out.length?seats(out)+'被放逐':r.tied.length?seats(r.tied)+'平票，进入 PK':lead.length?'平票，无人出局':'全员弃票，无人出局'
  r.result={text,votes,runoff}
  record(r,(runoff?'PK 投票':'放逐投票')+' · '+text)
  record(r,votes.map(([a,b])=>a+'→'+(b||'弃')).join('，'))
  eliminate(r,out,'result')
}
export function advance(r) {
  switch(r.phase) {
    case 'deal': night(r);break
    case 'night': {
      const lead=leaders(living(r).filter(p=>p.role==='wolf').map(p=>r.moves[p.id]))
      r.kill=lead.length?lead[random(lead.length)]:0
      record(r,'狼人'+(r.kill?'袭击'+r.kill+'号':'未行动'),true)
      for(const guard of living(r).filter(p=>p.role==='guard')) {
        guard.lastGuard=r.moves[guard.id]||0
        if(!guard.lastGuard)continue
        r.protected.push(guard.lastGuard)
        record(r,guard.id+'号守卫守护'+guard.lastGuard+'号',true)
      }
      if(r.config.gods.includes('witch')) enter(r,'witch',Math.min(20,r.config.time))
      else dawn(r)
      break
    }
    case 'witch': {
      for(const witch of living(r).filter(p=>p.role==='witch')) {
        const move=r.moves[witch.id]
        if(move===-1) {witch.save=false;r.saved=true;record(r,witch.id+'号女巫救下'+r.kill+'号',true)}
        if(move>0) {witch.poison=false;r.poisoned.push(move);record(r,witch.id+'号女巫毒杀'+move+'号',true)}
      }
      dawn(r);break
    }
    case 'dawn':case 'result':
      if(r.shooter && living(r).length) enter(r,'shot',r.config.time)
      else continueAfter(r)
      break
    case 'shot': {
      const target=r.moves[r.shooter]
      if(target) find(r,target).alive=false
      r.shotText=r.shooter+'号猎人'+(target?'开枪带走'+target+'号':'放弃开枪')
      record(r,r.shotText)
      r.shooter=target && find(r,target).role==='hunter'?target:0
      enter(r,'shotResult',6);break
    }
    case 'shotResult':
      if(r.shooter && living(r).length)enter(r,'shot',r.config.time)
      else continueAfter(r)
      break
    case 'talk':
      if(r.order.length>1) speak(r,r.order.slice(1))
      else enter(r,'vote',r.config.time)
      break
    case 'vote': tally(r);break
  }
}
function actors(r) {
  const ps=living(r)
  switch(r.phase) {
    case 'deal':return ps
    case 'night':return ps.filter(p=>['wolf','seer','guard'].includes(p.role))
    case 'witch':return ps.filter(p=>p.role==='witch')
    case 'talk':return [find(r,r.order[0])]
    case 'vote':return ps.filter(p=>!r.tied.includes(p.id))
    case 'shot':return [find(r,r.shooter)]
    default:return []
  }
}
function options(r,p) {
  if(!actors(r).includes(p) || Object.hasOwn(r.moves,p.id)) return []
  const others=living(r).filter(t=>t!==p)
  switch(r.phase) {
    case 'deal':case 'talk':return [0]
    case 'vote':return [0,...(r.tied.length?r.tied:ids(others))]
    case 'shot':return [0,...ids(others)]
    case 'witch':return [0,...(p.save && r.kill && (p.id!==r.kill||r.day===1)?[-1]:[]),...(p.poison?ids(others):[])]
    case 'night':
      if(p.role==='wolf') return [0,...ids(others.filter(t=>t.role!=='wolf'))]
      if(p.role==='guard') return [0,...ids(living(r)).filter(n=>n!==p.lastGuard)]
      return [0,...ids(others.filter(t=>!p.checks.some(c=>c.id===t.id)))]
    default:return []
  }
}
export function act(r,p,a) {
  if(!p || !a || a.seq!==r.seq || !r.players.includes(p)) return false
  if(r.phase==='lobby') {
    if(a.type==='name' && clean(a.name)) {p.name=clean(a.name);return true}
    if(p.id===1 && a.type==='configure' && valid(a.config) && a.config.total===r.config.total) {
      r.config=a.config
      r.seq++
      return true
    }
    if(p.id===1 && a.type==='start') return start(r)
    return false
  }
  if(r.phase==='over' && a.type==='again' && p.id===1) {
    r.players=r.players.filter(t=>t.online).map(t=>player(t.id,t.key,t.name))
    r.day=0; r.log=[]; r.result=null; r.winner=''; r.tied=[]
    enter(r,'lobby')
    return true
  }
  if(a.type!=='move' || !options(r,p).includes(a.value)) return false
  r.moves[p.id]=a.value
  if(r.phase==='night' && p.role==='seer' && a.value) {
    const wolf=find(r,a.value).role==='wolf'
    p.checks.push({id:a.value,wolf})
    record(r,p.id+'号预言家查验'+a.value+'号为'+(wolf?'狼人':'好人'),true)
  }
  if(actors(r).every(t=>Object.hasOwn(r.moves,t.id))) advance(r)
  return true
}
// Construct a separate view for every phone. Never broadcast the authority's snapshot.
export function view(r,p) {
  const {code,config,phase,seq,day,end,winner,result,tied}=r
  const over=phase==='over', mine=r.moves?.[p.id]
  const v={code,config,phase,seq,day,end,winner,result,tied,now:Date.now(),me:p.id,role:p.role,
    checks:p.checks,move:mine,options:options(r,p),
    players:r.players.map(({id,name,alive,online,role})=>({id,name,alive,online,role:over?role:undefined})),
    log:r.log.filter(e=>over||!e.privateLog)}
  if(p.role==='wolf') v.pack=ids(r.players.filter(t=>t.role==='wolf'))
  if(p.role==='witch') Object.assign(v,{save:p.save,poison:p.poison,kill:phase==='witch'&&p.alive&&p.save?r.kill:undefined})
  if(p.role==='guard') v.lastGuard=p.lastGuard
  if(phase==='talk') v.order=r.order
  if(phase==='shot') v.shooter=r.shooter
  if(phase==='shotResult') v.shotText=r.shotText
  if(phase==='dawn') v.dead=r.dead
  if(['deal','vote'].includes(phase)) {v.done=Object.keys(r.moves).length;v.required=actors(r).length}
  return v
}
