// Five real browser sessions use the published UI and PeerJS.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const url=process.argv[2]||'http://127.0.0.1:4173/'
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling']})
const pages=[],errors=[]
async function page(link){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 pages.push(p)
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(link)
 return p
}
const click=(p,k)=>p.locator('[data-do="'+k+'"]').click({timeout:10000})
const wait=(p,t)=>p.getByText(t,{exact:false}).first().waitFor({timeout:35000})
const all=fn=>Promise.all(pages.map(fn))
const same=t=>all(p=>wait(p,t))
const snap=(p,name)=>p.screenshot({path:'.tmp/'+name+'.png',fullPage:true})
const steps=async(p,...keys)=>{for(const key of keys)await click(p,key)}
const move=(p,n)=>steps(p,'pick:'+n,'move:'+n)
try{
 await mkdir('.tmp',{recursive:true})
 const h=await page(url)
 await snap(h,'v3')
 await steps(h,'category:1')
 await snap(h,'wolfTeam')
 await steps(h,'category:2')
 await snap(h,'specialRoles')
 await steps(h,'preset:6','step:total:-1','resetRoles','step:wolf:-1','step:seer:-1','step:villager:-1','step:villager:-1','step:villager:-1','step:hunter:1','category:1','step:white:1','step:king:1','category:2','step:fool:1','step:knight:1','create')
 await wait(h,'邀请好友')
 const code=await h.locator('.roomCode strong').innerText()
 await Promise.all(Array.from({length:4},async()=>click(await page(url+'#'+code),'join')))
 await same('玩家 5/5')
 await same('白狼王 × 1')
 await snap(h,'specialLobby')
 await click(h,'start');await same('确认身份')
 const players={},seats={}
 await all(async p=>{
  const name=await p.locator('.phase .info b').innerText()
  players[name]=p
  seats[name]=parseInt(await p.locator('[data-do=identity]').innerText())
 })
 console.log('dealt',seats)
 assert.deepEqual(Object.keys(players).sort(),['猎人','白痴','骑士','狼王','白狼王'].sort())
 await all(p=>click(p,'move:0'));await same('夜间行动')
 await move(players.狼王,0);await move(players.白狼王,0)
 await same('昨夜是平安夜')
 await wait(players.骑士,'发起决斗')
 await snap(players.骑士,'duel')
 await steps(players.骑士,'skill','target:'+seats.狼王)
 await players.骑士.getByRole('button',{name:'取消'}).click()
 await steps(players.白狼王,'skill','target:'+seats.猎人,'activate:'+seats.猎人)
 await same('白狼王自爆')
 console.log('white wolf exploded')
 await same('开枪选择')
 await move(players.猎人,seats.狼王)
 await same('开枪带走')
 await same('开枪选择')
 await move(players.狼王,seats.骑士)
 await same('好人阵营获胜')
 console.log('chain shots resolved')
 await click(h,'again');await same('玩家 5/5')
 await steps(h,'editRoles','category:1','step:white:-1','step:king:1','applyRoles')
 await same('狼王 × 2')
 assert.deepEqual(errors,[])
 console.log('role change synchronized')
} catch(e){
 console.log(errors)
 for(const p of pages)console.log((await p.locator('body').innerText({timeout:2000}).catch(()=>'' )).slice(0,190))
 throw e
} finally {await browser.close()}
