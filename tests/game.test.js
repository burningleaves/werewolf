import {test} from 'node:test'
import assert from 'node:assert/strict'
import {room,join,advance,act,view,preset,valid,gods} from '../src/game.js'
function create(roles,win='edge'){
 const config={total:roles.length,wolves:roles.filter(r=>r==='wolf').length,villagers:roles.filter(r=>r==='villager').length,gods:roles.filter(r=>gods.includes(r)),win,time:30,speech:60}
 const r=room('123456',config,'secret1','')
 for(let i=1;i<roles.length;i++)join(r,'secret'+(i+1),'')
 assert.ok(act(r,r.players[0],{seq:0,type:'start'}))
 r.players.forEach((p,i)=>p.role=roles[i])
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
 assert.equal(valid({...preset(9),wolves:5,villagers:1,win:'all',time:20,speech:30}),false)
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
 assert.deepEqual(r.dead,[]);assert.equal(r.save,false)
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
