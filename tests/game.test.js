import {test} from 'node:test'
import assert from 'node:assert/strict'
import {room,join,advance,act,view,preset,valid,gods,adjust,roles,count,allocated} from '../src/game.js'
function create(roles,win='edge'){
 const config={total:roles.length,wolves:roles.filter(r=>r==='wolf').length,villagers:roles.filter(r=>r==='villager').length,gods:roles.filter(r=>gods.includes(r)),win,time:30,speech:60}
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
function toVote(r){while(r.phase==='talk')advance(r);assert.equal(r.phase,'vote')}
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
 const config={...c,wolves:3,villagers:1,gods:[...gods,...gods]}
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
