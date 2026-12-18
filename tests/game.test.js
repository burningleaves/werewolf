import {test} from 'node:test'
import assert from 'node:assert/strict'
import {room,join,advance,act,view,preset,valid,gods,special,adjust,roles,count,allocated,shuffledDeck} from '../src/game.js'
function create(roles,win='edge'){
 const config={total:roles.length,wolves:roles.filter(r=>r==='wolf').length,special:roles.filter(r=>special.includes(r)),villagers:roles.filter(r=>r==='villager').length,gods:roles.filter(r=>gods.includes(r)),win,time:30,speech:60}
 const r=room('123456',config,'secret1','')
 for(let i=1;i<roles.length;i++)join(r,'secret'+(i+1),'')
 assert.ok(act(r,r.players[0],{seq:0,type:'start'}))
 r.players.forEach((p,i)=>Object.assign(p,{role:roles[i],save:true,poison:true,lastGuard:0}))
 advance(r)
 return r
}
const move=(r,id,value)=>act(r,r.players[id-1],{type:'move',seq:r.seq,value})
const play=(r,id,value)=>assert.equal(move(r,id,value),true)
const state=(r,id)=>view(r,r.players[id-1])
const small=['wolf','villager','villager','villager','seer']
test('repeat attack ties restrict the next ballot and preserve other night actions exactly once',()=>{
 const r=create(['wolf','white','beauty','seer','guard','elder','witch','villager','villager','villager'],'all')
 const initial=r.seq
 play(r,4,1);play(r,5,8);play(r,6,9)
 play(r,1,8);play(r,2,9);play(r,3,10)
 assert.equal(r.phase,'night');assert.equal(r.kill,0)
 assert.equal(r.seq,initial+1)
 assert.deepEqual(state(r,1).options,[0,8,9,10])
 assert.equal(state(r,3).done,0)
 assert.equal(state(r,3).required,3)
 assert.equal(state(r,5).move,8)
 assert.equal(state(r,5).wolfTie,undefined)
 assert.deepEqual(state(r,5).log,[])
 assert.equal(move(r,4,8),false)
 assert.equal(move(r,1,7),false)
 assert.equal(act(r,r.players[0],{type:'move',value:8,seq:initial}),false)
 play(r,1,9);play(r,2,8);play(r,3,0)
 assert.equal(state(r,2).wolfRevotes,2)
 assert.deepEqual(state(r,3).options,[0,8,9])
 assert.equal(move(r,2,10),false)
 play(r,1,8);play(r,2,8);play(r,3,9)
 assert.equal(r.phase,'charm');assert.equal(r.kill,8)
 play(r,3,0)
 assert.equal(state(r,7).kill,8)
 play(r,7,0)
 assert.deepEqual(r.dead,[])
 assert.deepEqual(r.protected,[8]);assert.deepEqual(r.muted,[9])
 assert.deepEqual(state(r,4).checks,[{id:1,wolf:true}])
 assert.equal(r.log.filter(e=>e.text.includes('守卫守护')).length,1)
 advance(r);nextNight(r)
 assert.equal(state(r,1).wolfTie,undefined)
 assert.ok(state(r,1).options.includes(10))
})
test('attack timeout counts valid ballots, never picks a random tied target',()=>{
 const r=create(['wolf','wolf','wolf','seer','villager','villager','villager'],'all')
 play(r,1,5);play(r,2,6);advance(r)
 assert.deepEqual(state(r,3).wolfTie,[5,6])
 assert.deepEqual(state(r,4).options,[])
 assert.equal(move(r,4,2),false)
 play(r,3,6);advance(r)
 assert.deepEqual(r.dead,[6])
 advance(r);nextNight(r)
 play(r,1,5);play(r,2,7);advance(r)
 assert.equal(state(r,1).wolfRevotes,1)
 advance(r)
 assert.equal(r.phase,'dawn');assert.equal(r.kill,0)
 assert.deepEqual(r.dead,[])
})
test('only the host can end a running match, even after elimination',()=>{
 const r=create(small)
 const end=(p,seq=r.seq)=>act(r,p,{type:'endMatch',seq})
 const before=structuredClone(r)
 assert.equal(end(r.players[1]),false)
 assert.equal(end(r.players[0],r.seq-1),false)
 assert.deepEqual(r,before)
 r.players[0].alive=false
 assert.ok(end(r.players[0]))
 assert.equal(r.phase,'over')
 assert.equal(r.winner,'')
 assert.equal(r.end,0)
 assert.equal(end(r.players[0]),false)
 for(const p of r.players){
   const v=view(r,p)
   assert.ok(v.endedEarly)
   assert.deepEqual(v.players.map(t=>t.role),small)
   assert.deepEqual(v.options,[])
   assert.match(v.log.at(-1).text,/提前结束/)
 }
 assert.ok(act(r,r.players[0],{type:'again',seq:r.seq}))
 assert.equal(end(r.players[0]),false)
 assert.equal(state(r,1).endedEarly,false)
 assert.equal(r.match,2)
 assert.ok(act(r,r.players[0],{type:'start',seq:r.seq}))
 assert.ok(end(r.players[0]))
})
test('early end drops partial ballots and ignores late actions without settling them',()=>{
 const r=create(small)
 daytime(r);toVote(r)
 play(r,2,1)
 const seq=r.seq
 assert.ok(act(r,r.players[0],{type:'endMatch',seq}))
 assert.equal(r.result,null)
 assert.deepEqual(r.moves,{})
 assert.ok(r.players.every(p=>p.alive))
 assert.equal(act(r,r.players[2],{type:'move',value:1,seq}),false)
 const final=structuredClone(r)
 advance(r)
 assert.deepEqual(r,final)
})
test('all 120 shuffle paths for five unique roles yield distinct permutations',t=>{
 const config={total:5,wolves:1,villagers:1,gods:['seer','guard','hunter']}
 const permutations=new Set()
 let draws=[]
 t.mock.method(crypto,'getRandomValues',sample=>{
   assert.ok(draws.length>0)
   sample[0]=draws.shift()
   return sample
 })
 for(let a=0;a<5;a++)for(let b=0;b<4;b++)for(let c=0;c<3;c++)for(let d=0;d<2;d++){
   // The first value must be rejected for a five-card deck.
   draws=[0xffffffff,a,b,c,d]
   const deck=shuffledDeck(config)
   assert.equal(draws.length,0)
   assert.deepEqual([...deck].sort(),['guard','hunter','seer','villager','wolf'])
   permutations.add(deck.join('/'))
 }
 assert.equal(permutations.size,120)
})
test('rematch clears game and private state, keeps connected seats and rejects stale commands',()=>{
 const r=create(['wolf','witch','guard','seer','villager','knight'])
 const old=r.players.slice()
 play(r,1,5);play(r,3,4);play(r,4,1);play(r,2,-1)
 advance(r)
 assert.ok(act(r,old[5],{seq:r.seq,type:'skill',value:1}))
 advance(r)
 assert.equal(r.phase,'over')
 const seq=r.seq
 assert.equal(act(r,old[2],{seq,type:'again'}),false)
 old[4].online=false
 assert.ok(act(r,old[0],{seq,type:'again'}))
 assert.equal(r.match,2)
 assert.equal(r.seq,seq+1)
 assert.equal(r.end,0)
 assert.equal(r.phase,'lobby')
 assert.deepEqual(r.log,[])
 assert.equal(r.moves,undefined)
 assert.equal(r.event,undefined)
 assert.equal(r.kill,undefined)
 assert.deepEqual(r.players.map(p=>p.id),[1,2,3,4,6])
 for(const seat of r.players){
   const prev=old[seat.id-1]
   assert.deepEqual(seat,{id:prev.id,key:prev.key,name:prev.name,alive:true,online:true,checks:[]})
   assert.throws(()=>view(r,prev))
   assert.equal(act(r,prev,{type:'name',name:'stale'}),false)
 }
 assert.equal(join(r,'replacement','新玩家').id,5)
 assert.ok(act(r,r.players[0],{seq:r.seq,type:'start'}))
 for(const p of r.players){
   assert.equal(act(r,p,{type:'move',value:0,seq}),false)
   assert.ok(act(r,p,{type:'move',value:0,seq:r.seq}))
 }
 assert.equal(r.phase,'night')
})
test('renaming only changes the authenticated seat and preserves moves, timer and identity',()=>{
 const r=create(small)
 play(r,5,1)
 const rename=name=>act(r,r.players[4],{type:'name',seq:r.seq-1,id:2,name})
 const before=structuredClone(r)
 assert.equal(rename('  '),false)
 assert.equal(rename('\u0000'),false)
 assert.equal(rename('   月下旅人  '),true)
 before.players[4].name='月下旅人'
 assert.deepEqual(r,before)
 assert.equal(state(r,2).players[4].name,'月下旅人')
 assert.equal(state(r,2).players[4].role,undefined)
 assert.equal(rename('12345678901234'),true)
 assert.equal(r.players[4].name,'1234567890')
})
const startVote=(r,id=1,seq=r.seq)=>act(r,r.players[id-1],{type:'startVote',seq})
function toVote(r){
 while(r.phase==='talk')advance(r)
 assert.equal(r.phase,'waitVote')
 assert.equal(r.end,0)
 assert.ok(startVote(r))
 assert.equal(r.phase,'vote')
}
test('speeches end without starting a ballot, even after reload; only host starts its timer',()=>{
 const r=create(small)
 assert.equal(startVote(r),false)
 advance(r)
 assert.equal(startVote(r),false)
 advance(r)
 const stale=r.seq
 assert.equal(startVote(r,2),false)
 while(r.phase==='talk')play(r,r.order[0],0)
 const saved=JSON.parse(JSON.stringify(r))
 advance(saved)
 assert.equal(saved.phase,'waitVote')
 assert.equal(saved.end,0)
 for(const p of saved.players)assert.deepEqual(state(saved,p.id).options,[])
 assert.equal(move(saved,2,1),false)
 assert.equal(startVote(saved,2),false)
 assert.equal(startVote(saved,1,stale),false)
 const before=Date.now()
 assert.ok(startVote(saved))
 assert.ok(saved.end>=before+saved.config.time*1000)
 play(saved,2,1)
 assert.equal(startVote(saved),false)
 assert.equal(state(saved,1).done,1)
})
test('eliminated host can end discussion early but cannot vote',()=>{
 const r=create(['villager','wolf','villager','villager','seer'])
 play(r,2,1);play(r,5,0);advance(r)
 assert.equal(r.players[0].alive,false)
 assert.equal(r.phase,'talk')
 const speaker=r.order[0],seq=r.seq
 assert.ok(startVote(r))
 assert.equal(act(r,r.players[speaker-1],{type:'move',seq,value:0}),false)
 assert.equal(move(r,1,2),false)
 assert.equal(state(r,1).required,4)
 assert.equal(state(r,2).done,0)
})
test('PK waits for the host even if both nominees are muted',()=>{
 const r=create(['wolf','villager','villager','elder','elder'])
 play(r,1,0);play(r,4,1);play(r,5,2)
 advance(r);toVote(r)
 ;[2,1,1,2,0].forEach((v,i)=>play(r,i+1,v))
 advance(r)
 assert.deepEqual(r.tied,[1,2])
 assert.equal(r.phase,'waitVote')
 assert.equal(startVote(r,3),false)
 toVote(r)
 assert.deepEqual(state(r,1).options,[])
 assert.deepEqual(state(r,3).options,[0,1,2])
})
test('all presets and invalid counts',()=>{
 for(let total=4;total<=19;total++)assert.equal(valid({...preset(total),win:'edge',time:20,speech:30}),total>=5&&total<=18)
 assert.equal(valid({...preset(9),wolves:5,villagers:1,win:'all',time:20,speech:30}),true)
 for(const wolves of [0,9])assert.equal(valid({total:9,wolves,villagers:9-wolves,gods:[],win:'all',time:20,speech:30}),false)
})
test('individual views omit private information and duplicate or stale actions fail',()=>{
 const r=create(small)
 const seq=r.seq
 assert.equal(move(r,2,1),false);assert.equal(move(r,1,1),false)
 play(r,5,1)
 assert.equal(move(r,5,2),false)
 assert.equal(state(r,5).checks[0].wolf,true)
 play(r,1,2)
 assert.equal(r.phase,'dawn')
 assert.equal(act(r,r.players[4],{type:'move',value:2,seq}),false)
 const v=JSON.stringify(state(r,3))
 assert.ok(!v.includes('secret')&&!v.includes('查验')&&!v.includes('袭击'))
 assert.ok(state(r,3).players.every(p=>!p.role))
 assert.throws(()=>join(r,'intruder',''))
 assert.equal(join(r,'secret3','').id,3)
 advance(r);toVote(r)
 assert.equal(move(r,2,3),false)
 play(r,1,3)
 assert.equal(state(r,3).done,1)
 assert.equal(state(r,3).move,undefined)
 assert.ok(!state(r,3).result)
})
test('PK limits speakers and voters and a second tie advances to another night',()=>{
 const r=create(small)
 advance(r);advance(r);toVote(r)
 ;[2,1,1,2,0].forEach((v,i)=>play(r,i+1,v))
 assert.deepEqual(r.tied,[1,2])
 advance(r);assert.deepEqual(r.order,[1,2]);toVote(r)
 assert.equal(move(r,1,2),false);assert.equal(move(r,4,3),false)
 play(r,3,1);play(r,4,2);advance(r)
 assert.deepEqual(r.dead,[])
 advance(r)
 assert.equal(r.day,2);assert.equal(r.phase,'night')
 advance(r);advance(r);toVote(r)
 play(r,2,1);advance(r);advance(r)
 assert.equal(r.winner,'好人')
 assert.equal(state(r,2).players[0].role,'wolf')
})
test('witch cannot double-dose or shoot a poisoned hunter, guard cannot repeat',()=>{
 const r=create([...small,'guard','hunter','witch'],'all')
 play(r,6,3);play(r,1,3);play(r,5,2)
 assert.equal(state(r,8).kill,3)
 play(r,8,7)
 assert.deepEqual(r.dead,[7]);assert.equal(r.shooter,0)
 advance(r);toVote(r);advance(r);advance(r)
 assert.equal(move(r,6,3),false)
 play(r,1,8);advance(r)
 assert.deepEqual(state(r,8).options,[0])
 advance(r);assert.deepEqual(r.dead,[8])
})
test('first-night self-save and hunter shot before win check',()=>{
 const r=create(['wolf','villager','villager','witch','hunter'])
 play(r,1,4);play(r,4,-1)
 assert.deepEqual(r.dead,[]);assert.equal(state(r,4).save,false)
 advance(r);toVote(r);play(r,2,5);advance(r);advance(r)
 assert.equal(r.phase,'shot')
 play(r,5,1);advance(r)
 assert.equal(r.winner,'好人')
})
test('edge win vs total elimination and timeouts',()=>{
 for(const win of ['edge','all']){
  const r=create(small,win)
  play(r,1,5);advance(r);advance(r)
  if(win==='edge') assert.equal(r.winner,'狼人')
  else {toVote(r);advance(r);assert.deepEqual(r.dead,[]);advance(r);assert.equal(r.day,2)}
 }
})
test('independent controls, host-only lobby edits and exact custom deck',()=>{
 const c={...preset(12),win:'edge',time:30,speech:60}
 for(const role of roles) {
  const changed=adjust(c,role,1)
  assert.equal(allocated(changed),13)
  assert.equal(valid(changed),false)
  for(const k of roles)assert.equal(count(changed,k),count(c,k)+Number(role===k))
  assert.deepEqual(roles.map(k=>count(adjust(changed,role,-1),k)),roles.map(k=>count(c,k)))
 }
 const config={...c,wolves:0,villagers:1,special:[...special,...special],gods:['seer','hunter','witch','elder','elder']}
 const r=room('123456',c,'key1','')
 for(let n=2;n<=12;n++)join(r,'key'+n,'')
 const change={seq:0,type:'configure',config}
 assert.equal(act(r,r.players[1],change),false)
 assert.equal(act(r,r.players[0],{...change,config:{...config,gods:['unknown',...gods]}}),false)
 assert.ok(act(r,r.players[0],change))
 assert.deepEqual(state(r,2).config,config)
 assert.ok(act(r,r.players[0],{seq:r.seq,type:'start'}))
 assert.equal(act(r,r.players[0],{...change,seq:r.seq}),false)
 for(const role of roles)assert.equal(r.players.filter(p=>p.role===role).length,count(config,role))
})
test('two witches choose independently and keep separate inventories',()=>{
 const r=create(['wolf','witch','witch','villager','villager','villager'])
 play(r,1,4);play(r,2,-1);play(r,3,5)
 assert.deepEqual(r.dead,[5])
 assert.equal(state(r,2).save,false);assert.equal(state(r,2).poison,true)
 assert.equal(state(r,3).save,true);assert.equal(state(r,3).poison,false)
 advance(r);toVote(r);advance(r);advance(r);play(r,1,6)
 assert.equal(state(r,2).kill,undefined);assert.equal(state(r,3).kill,6)
 assert.equal(move(r,2,-1),false);assert.equal(move(r,3,2),false)
 play(r,2,0);play(r,3,-1)
 assert.deepEqual(r.dead,[])
})
test('simultaneous poison kills stack, same target is removed only once',()=>{
 for(const target of [4,5]){
  const r=create(['wolf','witch','witch','villager','villager','villager'])
  play(r,1,6);play(r,2,4);play(r,3,target)
  assert.deepEqual(r.dead,target===4?[4,6]:[4,5,6])
 }
})
test('guards and seers have independent private histories',()=>{
 const r=create(['wolf','guard','guard','seer','seer','villager','villager'])
 play(r,2,6);play(r,3,7);play(r,4,1);play(r,5,2);play(r,1,7)
 assert.deepEqual(r.dead,[])
 advance(r);toVote(r);advance(r);advance(r)
 for(const [id,blocked,free] of [[2,6,7],[3,7,6],[4,1,2],[5,2,1]]){
   assert.ok(!state(r,id).options.includes(blocked))
   assert.ok(state(r,id).options.includes(free))
 }
 assert.deepEqual(state(r,4).checks,[{id:1,wolf:true}])
 assert.deepEqual(state(r,5).checks,[{id:2,wolf:false}])
})
test('empty villager group is ignored and hunters may chain their shots',()=>{
 const r=create(['wolf','hunter','hunter','hunter','hunter'])
 play(r,1,0);advance(r)
 assert.equal(r.phase,'talk')
 toVote(r);play(r,1,2);advance(r);advance(r)
 play(r,2,3);advance(r)
 assert.equal(r.shooter,3);assert.equal(move(r,2,1),false)
 play(r,3,1);advance(r)
 assert.equal(r.winner,'好人')
})
test('random full games do not deadlock or skip vote resolutions',()=>{
 for(let i=0;i<100;i++){
  const c=preset(5+i%14)
  const r=create([...c.gods,...Array(c.wolves).fill('wolf'),...Array(c.villagers).fill('villager')],i%2?'all':'edge')
  for(let n=0;n<1000 && r.phase!=='over';n++){
   if(r.phase==='waitVote'){toVote(r);continue}
   const seq=r.seq
   for(const p of r.players){
    const choices=state(r,p.id).options
    if(choices.length)play(r,p.id,choices[Math.floor(Math.random()*choices.length)])
    if(seq!==r.seq)break
   }
   if(seq===r.seq)advance(r)
  }
  assert.equal(r.phase,'over')
 }
})
const skill=(r,id,value)=>act(r,r.players[id-1],{seq:r.seq,type:'skill',value})
function daytime(r){
 while(['night','charm','witch','dawn'].includes(r.phase))advance(r)
 assert.equal(r.phase,'talk')
}
function nextNight(r){
 toVote(r);advance(r);advance(r)
 assert.equal(r.phase,'night')
}
test('only special wolves can form the pack; checks, team and shot privacy',()=>{
 const r=create(['king','white','beauty','seer','villager','villager','villager','villager'],'all')
 for(const id of [1,2,3])assert.deepEqual(state(r,id).pack,[1,2,3])
 assert.equal(state(r,4).pack,undefined)
 assert.equal(move(r,1,3),false)
 play(r,4,2);assert.deepEqual(state(r,4).checks,[{id:2,wolf:true}])
 play(r,1,1);play(r,2,1);play(r,3,0);play(r,3,0)
 assert.equal(r.shooter,1)
 advance(r);assert.equal(r.phase,'shot')
 assert.equal(state(r,5).players[0].role,undefined)
 play(r,1,5);assert.ok(!r.players[4].alive)
 advance(r);assert.equal(r.phase,'talk')
})
test('king voted out shoots hunter, hunter shoots second king, victory waits for shots',()=>{
 const r=create(['king','hunter','king','villager','villager'],'all')
 daytime(r);toVote(r);play(r,2,1);advance(r);advance(r)
 for(const [id,target] of [[1,2],[2,3],[3,4]]){
   assert.equal(r.shooter,id);assert.equal(r.phase,'shot')
   play(r,id,target);advance(r)
 }
 assert.equal(r.winner,'好人')
})
test('poisoned king and exploding king cannot shoot',()=>{
 const r=create(['king','witch','villager','villager','villager'])
 play(r,1,1);play(r,2,1);assert.equal(r.shooter,0)
 advance(r);assert.equal(r.winner,'好人')
 const b=create(['king','wolf','villager','villager','villager'])
 daytime(b);assert.ok(skill(b,1,0));advance(b)
 assert.equal(b.phase,'night');assert.equal(b.shooter,0)
})
test('white king explodes only in speeches, kills target and goes to next night',()=>{
 const r=create(['white','white','hunter','villager','villager'],'all')
 assert.equal(skill(r,1,2),false);daytime(r)
 assert.equal(skill(r,1,1),false);assert.equal(skill(r,4,1),false)
 assert.ok(skill(r,1,3));assert.equal(skill(r,2,4),false)
 assert.equal(r.phase,'event');advance(r);play(r,3,4);advance(r)
 assert.equal(r.phase,'night');assert.equal(r.day,2)
 daytime(r);toVote(r);assert.equal(skill(r,2,5),false)
 play(r,5,2);advance(r);advance(r);assert.equal(r.winner,'好人')
})
test('knight suppresses wolf death effects and cannot duel twice',()=>{
 for(const role of ['king','beauty','white']){
  const r=create([role,'wolf','knight','villager','villager'],'all')
  advance(r);if(r.phase==='charm')play(r,1,4)
  advance(r);assert.equal(skill(r,3,3),false);assert.ok(skill(r,3,1))
  assert.equal(r.shooter,0);assert.ok(r.players[3].alive)
  advance(r);assert.equal(r.phase,'night');daytime(r)
  assert.equal(skill(r,3,2),false);assert.equal(state(r,3).skill,undefined)
 }
})
test('knight miss resumes current speaker and removes dead knight from voting',()=>{
 const r=create(['wolf','knight','knight','villager','villager'])
 daytime(r);r.order=[3,4,2,1,5]
 assert.ok(skill(r,2,5));advance(r);assert.deepEqual(r.order,[3,4,1,5])
 assert.ok(skill(r,3,5));advance(r)
 assert.equal(r.phase,'over');assert.equal(r.winner,'狼人')
})
test('fool survives exile and speaks, cannot vote or be voted, still dies by wolf',()=>{
 const r=create(['wolf','fool','villager','villager','villager'])
 daytime(r);toVote(r);play(r,1,2);advance(r)
 assert.ok(r.players[1].alive);assert.equal(state(r,3).players[1].role,'fool')
 advance(r);daytime(r);assert.ok(r.order.includes(2))
 toVote(r);assert.equal(state(r,2).required,4)
 assert.equal(move(r,2,1),false);assert.equal(move(r,3,2),false)
 advance(r);advance(r);play(r,1,2);assert.ok(!r.players[1].alive)
})
test('beauty can charm after voting, cannot repeat, linked deaths do not shoot',()=>{
 const r=create(['beauty','hunter','villager','villager','villager'],'all')
 play(r,1,0);play(r,1,3);advance(r);nextNight(r)
 play(r,1,0);assert.equal(move(r,1,3),false);play(r,1,2)
 advance(r);toVote(r);play(r,2,1);advance(r)
 assert.deepEqual(r.dead,[1,2]);assert.equal(r.shooter,0)
 advance(r);assert.equal(r.winner,'好人')
})
test('gravekeeper privately learns real exile only; elder skips talk and PK but retains votes',()=>{
 const r=create(['white','wolf','grave','elder','villager','villager'],'all')
 play(r,4,2);daytime(r);assert.ok(!r.order.includes(2));toVote(r)
 play(r,2,1);play(r,4,2);advance(r);advance(r)
 assert.deepEqual(r.order,[1]);toVote(r);play(r,5,1);advance(r);advance(r)
 assert.equal(move(r,4,2),false);assert.deepEqual(state(r,3).checks,[{id:1,wolf:true}])
 assert.deepEqual(state(r,2).checks,[])
})
test('bear checks surviving neighbors around the table after night kills',()=>{
 const r=create(['bear','villager','wolf','villager','villager'])
 play(r,3,0);assert.deepEqual(r.announcements,['熊没有咆哮'])
 advance(r);nextNight(r);play(r,3,2);assert.deepEqual(r.announcements,['熊咆哮了'])
})
test('slayer ignores poison, hunts on night two, and dies for hunting good players',()=>{
 for(const target of [1,5]){
   const r=create(['king','slayer','witch','villager','villager'],'all')
   assert.equal(move(r,2,1),false);play(r,1,0);play(r,3,2);assert.deepEqual(r.dead,[])
   advance(r);nextNight(r);play(r,1,0);play(r,2,target);play(r,3,0)
   assert.deepEqual(r.dead,[target===1?1:2]);assert.equal(r.shooter,0)
 }
})
test('all roles at one table complete randomized sessions without deadlocks',()=>{
 for(let i=0;i<80;i++){
   const r=create([...roles,roles[i%roles.length],...['villager','villager']],'all')
   for(let n=0;n<900 && r.phase!=='over';n++){
     if(r.phase==='waitVote'){toVote(r);continue}
     const seq=r.seq
     for(const p of r.players){
       const v=state(r,p.id)
       if(v.skill && Math.random()<.08)skill(r,p.id,v.skill==='explode'?0:v.players.find(t=>t.alive&&t.id!==p.id).id)
       else if(v.options.length)play(r,p.id,v.options[Math.floor(Math.random()*v.options.length)])
       if(seq!==r.seq)break
     }
     if(seq===r.seq)advance(r)
   }
   assert.equal(r.phase,'over')
 }
})
