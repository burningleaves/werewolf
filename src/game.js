export const names = {
  wolf:'狼人', villager:'平民', seer:'预言家', witch:'女巫', hunter:'猎人', guard:'守卫',
  king:'狼王', white:'白狼王', beauty:'狼美人', fool:'白痴', knight:'骑士',
  grave:'守墓人', elder:'禁言长老', bear:'熊', slayer:'猎魔人'
}
export const gods = ['seer','witch','hunter','guard','fool','knight','grave','elder','bear','slayer']
export const special = ['king','white','beauty']
const isWolf=p=>p.role==='wolf'||special.includes(p.role)
export const wolfCount=c=>c.wolves+(c.special?.length||0)
export const roles = Object.keys(names)
export function count(c,role) {
  if(role==='wolf')return c.wolves
  if(role==='villager')return c.villagers
  return (special.includes(role)?c.special||[]:c.gods).filter(g=>g===role).length
}
export const allocated=c=>wolfCount(c)+c.villagers+c.gods.length
export function adjust(c,key,by) {
  if(![1,-1].includes(by))return c
  if(key==='total')return c.total+by>=5 && c.total+by<=18?{...c,total:c.total+by}:c
  if(!roles.includes(key) || count(c,key)+by<0 || count(c,key)+by>18)return c
  if(key==='wolf')return {...c,wolves:c.wolves+by}
  if(key==='villager')return {...c,villagers:c.villagers+by}
  const group=special.includes(key)?'special':'gods'
  const cards=[...(c[group]||[])]
  if(by>0)cards.push(key)
  else cards.splice(cards.indexOf(key),1)
  return {...c,[group]:cards}
}
export function preset(total) {
  const wolves = Math.floor(total/3)
  const count = total < 6 ? 1 : total < 9 ? 2 : total < 12 ? 3 : 4
  return {total,wolves,special:[],gods:gods.slice(0,count),villagers:total-wolves-count}
}
export function valid(c) {
  return !!c && Array.isArray(c.gods) && [c.total,c.wolves,c.villagers].every(Number.isInteger) && c.total>=5 && c.total<=18
    && Array.isArray(c.special??[]) && (c.special??[]).every(g=>special.includes(g))
    && c.wolves>=0 && wolfCount(c)>=1 && wolfCount(c)<c.total && c.villagers>=0
    && c.gods.every(g=>gods.includes(g)) && allocated(c)===c.total
    && [30,60,90,120].includes(c.speech) && [20,30,45,60].includes(c.time)
    && ['edge','all'].includes(c.win)
}
export function room(code,config,key,name) {
  if (!valid(config)) throw Error('请检查人数和阵营配置')
  return lobby(code,config,[player(1,key,name)],0,1)
}
function lobby(code,config,players,seq,match) {
  return {code,config,phase:'lobby',seq,match,players,log:[],day:0,end:0}
}
function rematch(r) {
  const seats=r.players.filter(p=>p.online).map(p=>player(p.id,p.key,p.name))
  // Keep the room reference and advance the sequence to reject late actions.
  // Recreate everything else so no previous role, effect or vote survives.
  const next=lobby(r.code,r.config,seats,r.seq+1,(r.match??1)+1)
  for(const field of Object.keys(r))delete r[field]
  Object.assign(r,next)
}
export function cleanName(name) { return typeof name==='string'? Array.from(name.replace(/[\p{C}]/gu,'').trim()).slice(0,10).join('').trim():'' }
function player(id,key,name) {
  return {id,key,name:cleanName(name)||id+'号玩家',alive:true,online:true,checks:[]}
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
// Use only whole groups of n equally likely values, including for non-power-of-two deck sizes.
function random(n) {
  const limit=2**32-(2**32 % n)
  const sample=new Uint32Array(1)
  do {crypto.getRandomValues(sample)} while(sample[0]>=limit)
  return sample[0]%n
}
export function shuffledDeck(config) {
  const deck=roles.flatMap(role=>Array(count(config,role)).fill(role))
  for(let i=deck.length-1;i>0;i--){
    const j=random(i+1)
    const card=deck[i]
    deck[i]=deck[j]
    deck[j]=card
  }
  return deck
}
function start(r) {
  const c=r.config
  if(r.players.length!==c.total || !r.players.every(p=>p.online)) return false
  const deck=shuffledDeck(c)
  for(const [i,p] of r.players.entries()) {
    p.role=deck[i]
    if(p.role==='witch')Object.assign(p,{save:true,poison:true})
    if(p.role==='guard')p.lastGuard=0
  }
  Object.assign(r,{day:1,log:[],dead:[],tied:[],winner:'',result:null,exile:0,muted:[],shots:[]})
  enter(r,'deal',20)
  return true
}
function night(r) {
  if(r.exile) {
    const wolf=isWolf(find(r,r.exile))
    for(const p of living(r).filter(p=>p.role==='grave')) {
      p.checks.push({id:r.exile,wolf})
      record(r,p.id+'号守墓人得知'+r.exile+'号是'+(wolf?'狼人':'好人'),true)
    }
  }
  r.exile=0; r.muted=[]; r.hunted=[]; r.announcements=[]
  r.tied=[]; r.dead=[]; r.result=null
  r.kill=0; r.protected=[]; r.poisoned=[]; r.wolfTie=[]; r.wolfRevotes=0
  r.saved=false
  enter(r,'night',r.config.time)
}
function winner(r) {
  const ps=living(r)
  if(!ps.some(isWolf)) return '好人'
  if(ps.every(isWolf)) return '狼人'
  if(r.config.win==='edge' && ((r.config.villagers && !ps.some(p=>p.role==='villager')) ||
     (r.config.gods.length && !ps.some(p=>gods.includes(p.role))))) return '狼人'
  return ''
}
function continueAfter(r) {
  r.winner=winner(r)
  if(r.winner) { enter(r,'over'); return }
  if(r.after==='resume') {
    speak(r,r.order,r.remaining)
  } else if(r.after==='dawn') {
    const order=ids(living(r)), i=random(order.length)
    speak(r,order.slice(i).concat(order.slice(0,i)))
  } else if(r.tied.length) speak(r,[...r.tied])
  else { r.day++; night(r) }
}
// Resolve simultaneous deaths before processing any follow-up shots.
function casualties(r,victims,reason) {
  const dead=[...new Set(victims)].map(id=>find(r,id)).filter(p=>p?.alive)
  for(const p of dead)p.alive=false
  const followers=[]
  for(const p of dead) {
    if(reason==='duel'||reason==='explode')continue
    if(p.role==='beauty' && p.charm) {
      const target=find(r,p.charm)
      if(target?.alive) {
        target.alive=false
        followers.push(target.id)
        record(r,p.id+'号狼美人魅惑带走'+target.id+'号',true)
      }
    }
    if(['hunter','king'].includes(p.role) &&
       !(reason==='night' && (r.poisoned.includes(p.id)||r.hunted.includes(p.id)))) {
      r.shots.push(p.id)
    }
  }
  return followers
}
function eliminate(r,dead,after) {
  r.after=after
  r.shots=[]
  const linked=casualties(r,dead,after==='dawn'?'night':'vote')
  r.dead=[...dead,...linked]
  r.shooter=r.shots.shift()||0
  if(after==='result' && linked.length)r.result.text+='，'+seats(linked)+'跟随出局'
  enter(r,after,8)
}
function dawn(r) {
  const dead=new Set([...r.poisoned,...r.hunted])
  if(r.kill && !r.saved && !r.protected.includes(r.kill)) dead.add(r.kill)
  eliminate(r,[...dead],'dawn')
  record(r,r.dead.length?'昨夜出局：'+seats(r.dead):'昨夜平安无事')
  const ps=living(r)
  r.muted=r.muted.filter(id=>find(r,id).alive)
  if(r.muted.length)r.announcements.push(seats(r.muted)+'今日被禁言')
  const bears=ps.filter(p=>p.role==='bear')
  if(r.config.gods.includes('bear')) {
    const roar=bears.filter(p=>{
      const i=ps.indexOf(p)
      return [i-1,i+1].some(n=>isWolf(ps[(n+ps.length)%ps.length]))
    }).length
    r.announcements.push(roar?(roar>1?roar+' 只熊':'熊')+'咆哮了':'熊没有咆哮')
  }
  for(const text of r.announcements)record(r,text)
}
function speak(r,order,time=r.config.speech) {
  r.order=order.filter(id=>find(r,id).alive&&!r.muted.includes(id))
  if(r.order.length)enter(r,'talk',time)
  else enter(r,'waitVote')
}
const discussing=r=>r.phase==='talk'||r.phase==='waitVote'
function daySkill(r,p) {
  if(!discussing(r)||!p.alive)return
  if(p.role==='knight'&&!p.dueled&&!r.tied.length)return 'duel'
  if(p.role==='white')return 'drag'
  if(['wolf','king'].includes(p.role))return 'explode'
}
function interrupt(r,p,target) {
  const skill=daySkill(r,p)
  if(!skill)return false
  const t=find(r,target)
  if(skill==='explode'?target!==0:(!t?.alive||t===p))return false
  r.shots=[];r.after='endDay'
  if(skill==='duel'){
    p.dueled=true
    const won=isWolf(t)
    casualties(r,[won?t.id:p.id],'duel')
    r.event=p.id+'号骑士决斗'+t.id+'号，'+(won?'狼人出局，结束白天':'对方是好人，骑士出局')
    if(!won){
      r.after='resume'
      r.remaining=!r.end||p.id===r.order[0]?r.config.speech:Math.max(1,(r.end-Date.now())/1000)
    }
  }else{
    casualties(r,[p.id],'explode')
    const linked=t?casualties(r,[t.id],'drag'):[]
    r.event=p.id+'号'+names[p.role]+'自爆'+(t?'，带走'+t.id+'号':'')+(linked.length?'，'+seats(linked)+'跟随出局':'')
  }
  r.tied=[]
  record(r,r.event)
  r.shooter=r.shots.shift()||0
  enter(r,'event',7)
  return true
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
  r.tied=!runoff && lead.length>1 && actors(r).some(p=>!lead.includes(p.id)) ? lead:[]
  const out=lead.length===1?lead:[]
  let text=out.length?seats(out)+'被放逐':r.tied.length?seats(r.tied)+'平票，进入 PK':lead.length?'平票，无人出局':'全员弃票，无人出局'
  const exiled=find(r,out[0])
  if(exiled?.role==='fool'){
    exiled.revealed=true
    text=exiled.id+'号白痴翻牌留场，失去投票权'
    out.pop()
  }
  r.exile=out[0]||0
  r.result={text,votes,runoff}
  eliminate(r,out,'result')
  record(r,(runoff?'PK 投票':'放逐投票')+' · '+r.result.text)
  record(r,votes.map(([a,b])=>a+'→'+(b||'弃')).join('，'))
}
function medicine(r) {
  if(r.config.gods.includes('witch'))enter(r,'witch',20)
  else dawn(r)
}
function resolveAttack(r) {
  const wolves=living(r).filter(isWolf)
  const lead=leaders(wolves.map(p=>r.moves[p.id]))
  if(lead.length>1) {
    r.wolfTie=lead
    r.wolfRevotes=(r.wolfRevotes||0)+1
    record(r,'狼队袭击平票，重选目标：'+seats(lead),true)
    // Keep other roles' submissions. Resolve them once, after the last ballot.
    const moves=r.moves
    for(const wolf of wolves)delete moves[wolf.id]
    enter(r,'night',r.config.time)
    r.moves=moves
    return false
  }
  r.wolfTie=[]
  r.kill=lead[0]||0
  record(r,'狼人'+(r.kill?'袭击'+r.kill+'号':'未行动'),true)
  return true
}
export function advance(r) {
  switch(r.phase) {
    case 'deal': night(r);break
    case 'night': {
      if(!resolveAttack(r))break
      for(const guard of living(r).filter(p=>p.role==='guard')) {
        guard.lastGuard=r.moves[guard.id]||0
        if(!guard.lastGuard)continue
        r.protected.push(guard.lastGuard)
        record(r,guard.id+'号守卫守护'+guard.lastGuard+'号',true)
      }
      for(const p of living(r)) {
        const id=r.moves[p.id]
        if(p.role==='elder') {
          p.lastMute=id||0
          if(id && !r.muted.includes(id))r.muted.push(id)
          if(id)record(r,p.id+'号禁言长老禁言'+id+'号',true)
        }
        if(p.role==='slayer' && id) {
          const hit=isWolf(find(r,id))
          r.hunted.push(hit?id:p.id)
          record(r,p.id+'号猎魔人狩猎'+id+'号'+(hit?'成功':'失败'),true)
        }
      }
      if(count(r.config,'beauty'))enter(r,'charm',20)
      else medicine(r)
      break
    }
    case 'charm': {
      for(const p of living(r).filter(p=>p.role==='beauty')){
        p.charm=r.moves[p.id]||0
        if(p.charm)record(r,p.id+'号狼美人魅惑'+p.charm+'号',true)
      }
      medicine(r)
      break
    }
    case 'witch': {
      for(const witch of living(r).filter(p=>p.role==='witch')) {
        const move=r.moves[witch.id]
        if(move===-1) {witch.save=false;r.saved=true;record(r,witch.id+'号女巫救下'+r.kill+'号',true)}
        if(move>0) {
          witch.poison=false
          const immune=find(r,move).role==='slayer'
          if(!immune)r.poisoned.push(move)
          record(r,witch.id+'号女巫对'+move+'号使用毒药'+(immune?'，猎魔人免疫':''),true)
        }
      }
      dawn(r);break
    }
    case 'dawn':case 'result':case 'event':case 'shotResult':
      if(r.shooter && living(r).length) enter(r,'shot',r.config.time)
      else continueAfter(r)
      break
    case 'shot': {
      const target=r.moves[r.shooter]
      const linked=target?casualties(r,[target],'shot'):[]
      r.shotText=r.shooter+'号'+(target?'开枪带走'+target+'号':'放弃开枪')+(linked.length?'，'+seats(linked)+'跟随出局':'')
      record(r,r.shotText)
      r.shooter=r.shots.shift()||0
      enter(r,'shotResult',6);break
    }
    case 'talk': speak(r,r.order.slice(1));break
    case 'vote': tally(r);break
  }
}
function actors(r) {
  const ps=living(r)
  switch(r.phase) {
    case 'deal':return ps
    case 'night':
      if(r.wolfTie?.length)return ps.filter(isWolf)
      return ps.filter(p=>isWolf(p)||['seer','guard','elder'].includes(p.role)||(p.role==='slayer'&&r.day>=2))
    case 'charm':return ps.filter(p=>p.role==='beauty')
    case 'witch':return ps.filter(p=>p.role==='witch')
    case 'talk':return [find(r,r.order[0])]
    case 'vote':return ps.filter(p=>!p.revealed&&!r.tied.includes(p.id))
    case 'shot':return [find(r,r.shooter)]
    default:return []
  }
}
function options(r,p) {
  if(!actors(r).includes(p) || Object.hasOwn(r.moves,p.id)) return []
  const others=living(r).filter(t=>t!==p)
  switch(r.phase) {
    case 'deal':case 'talk':return [0]
    case 'vote':return [0,...(r.tied.length?r.tied:ids(others.filter(t=>!t.revealed)))]
    case 'charm':return [0,...ids(others.filter(t=>t.id!==p.charm))]
    case 'shot':return [0,...ids(others)]
    case 'witch':return [0,...(p.save && r.kill && (p.id!==r.kill||r.day===1)?[-1]:[]),...(p.poison?ids(others):[])]
    case 'night':
      if(r.wolfTie?.length)return [0,...r.wolfTie]
      if(isWolf(p))return [0,...ids(living(r).filter(t=>!isWolf(t)||t.role==='king'))]
      if(p.role==='guard') return [0,...ids(living(r)).filter(n=>n!==p.lastGuard)]
      if(p.role==='elder')return [0,...ids(others.filter(t=>t.id!==p.lastMute))]
      if(p.role==='slayer')return [0,...ids(others)]
      return [0,...ids(others.filter(t=>!p.checks.some(c=>c.id===t.id)))]
    default:return []
  }
}
export function act(r,p,a) {
  if(!p || !a || !r.players.includes(p)) return false
  // A nickname belongs to the authenticated seat and is independent of turn timing.
  if(a.type==='name') {
    const name=cleanName(a.name)
    if(!name)return false
    p.name=name
    return true
  }
  if(a.seq!==r.seq)return false
  if(r.phase==='lobby') {
    if(p.id===1 && a.type==='configure' && valid(a.config) && a.config.total===r.config.total) {
      r.config=a.config
      r.seq++
      return true
    }
    if(p.id===1 && a.type==='start') return start(r)
    return false
  }
  if(a.type==='endMatch') {
    if(p.id!==1 || r.phase==='over')return false
    r.endedEarly=true
    r.winner=''
    record(r,'房主提前结束本局，未判胜负')
    enter(r,'over')
    return true
  }
  if(r.phase==='over' && a.type==='again' && p.id===1) {
    rematch(r)
    return true
  }
  if(a.type==='startVote') {
    if(p.id!==1 || !discussing(r))return false
    r.order=[]
    enter(r,'vote',r.config.time)
    if(!actors(r).length)tally(r)
    return true
  }
  if(a.type==='skill')return interrupt(r,p,a.value)
  if(a.type!=='move' || !options(r,p).includes(a.value)) return false
  r.moves[p.id]=a.value
  if(r.phase==='night' && p.role==='seer' && a.value) {
    const wolf=isWolf(find(r,a.value))
    p.checks.push({id:a.value,wolf})
    record(r,p.id+'号预言家查验'+a.value+'号为'+(wolf?'狼人':'好人'),true)
  }
  if(actors(r).every(t=>Object.hasOwn(r.moves,t.id))) advance(r)
  return true
}
// Construct a separate view for every phone. Never broadcast the authority's snapshot.
export function view(r,p) {
  if(!r.players.includes(p))throw Error('无效的玩家记录')
  const {code,config,phase,seq,day,end,winner,result,tied}=r
  const over=phase==='over', mine=r.moves?.[p.id]
  const v={code,config,phase,seq,match:r.match??1,day,end,winner,endedEarly:!!r.endedEarly,result,tied,now:Date.now(),me:p.id,role:p.role,
    checks:p.checks,move:mine,options:options(r,p),
    players:r.players.map(({id,name,alive,online,role,revealed})=>({id,name,alive,online,role:over||revealed?role:undefined})),
    log:r.log.filter(e=>over||!e.privateLog)}
  if(isWolf(p))v.pack=ids(r.players.filter(isWolf))
  if(phase==='night' && r.wolfTie?.length && p.alive && isWolf(p)) {
    const wolves=actors(r)
    v.wolfTie=[...r.wolfTie]
    v.wolfRevotes=r.wolfRevotes
    v.done=wolves.filter(w=>Object.hasOwn(r.moves,w.id)).length
    v.required=wolves.length
  }
  if(p.role==='beauty')v.charm=p.charm
  if(p.role==='elder')v.lastMute=p.lastMute
  if(p.role==='witch') Object.assign(v,{save:p.save,poison:p.poison,kill:phase==='witch'&&p.alive&&p.save?r.kill:undefined})
  if(p.role==='guard') v.lastGuard=p.lastGuard
  if(discussing(r)) {v.order=r.order;v.skill=daySkill(r,p)}
  if(phase==='event')v.event=r.event
  if(discussing(r)||phase==='dawn'||phase==='vote')v.muted=r.muted
  if(phase==='shot') v.shooter=r.shooter
  if(phase==='shotResult') v.shotText=r.shotText
  if(phase==='dawn'){v.dead=r.dead;v.announcements=r.announcements}
  if(['deal','vote'].includes(phase)) {v.done=Object.keys(r.moves).length;v.required=actors(r).length}
  return v
}
