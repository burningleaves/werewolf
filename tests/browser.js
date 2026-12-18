// Run manually with a local server, or pass a published URL.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const url=process.argv[2] || 'http://127.0.0.1:4173/'
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling']})
const pages=[],errors=[]
const click=(p,k)=>p.locator('[data-do="'+k+'"]').click({timeout:8000})
const wait=(p,t,timeout=22000)=>p.getByText(t,{exact:false}).first().waitFor({timeout})
async function page(i,link){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 pages[i]=p
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')console.log(i,m.text().slice(0,140))})
 await p.goto(link)
 return p
}
const all=fn=>Promise.all(pages.map(fn))
const same=t=>all(p=>wait(p,t))
const snapshot=async (p,name)=>p.screenshot({path:'.tmp/'+name+'.png',fullPage:true})
try{
 await mkdir('.tmp',{recursive:true})
 const h=await page(0,url)
 await snapshot(h,'home')
 await click(h,'preset:6')
 await click(h,'step:total:-1')
 assert.ok(await h.locator('[data-do=create]').isDisabled())
 await click(h,'resetRoles')
 await click(h,'step:witch:1')
 await click(h,'step:witch:1')
 await click(h,'step:villager:-1')
 await click(h,'step:villager:-1')
 await click(h,'create')
 await wait(h,'邀请好友',35000)
 const code=await h.locator('.roomCode strong').innerText()
 console.log('room',code)
 await click(h,'invite')
 await h.locator('#qr').waitFor()
 await click(h,'close')
 await Promise.all([1,2,3,4].map(async i=>{
   const p=await page(i,i===1?url:url+'#'+code)
   if(i===1){await click(p,'joinTab');await p.fill('#code',code)}
   await p.fill('#nickname','旅人'+i)
   await click(p,'join')
   await wait(p,'邀请好友',36000)
 }))
 await same('玩家 5/5')
 await same('女巫 × 2')
 assert.equal(await pages[2].locator('[data-do=editRoles]').count(),0)
 await click(h,'editRoles')
 await click(h,'step:witch:-1')
 await click(h,'step:witch:-1')
 await click(h,'step:seer:1')
 await click(h,'fill')
 await click(h,'applyRoles')
 await same('预言家 × 2')
 console.log('joined')
 await snapshot(h,'lobby')
 await pages[2].reload()
 await wait(pages[2],'玩家 5/5')
 await h.locator('[data-do=start]:enabled').waitFor()
 console.log('guest rejoined')
 await h.reload()
 await h.locator('[data-do=start]:enabled').waitFor({timeout:35000})
 console.log('host rejoined')
 await click(h,'start');await same('确认身份')
 const roles=await all(p=>p.locator('.phase .info b').innerText())
 console.log('roles',roles)
 assert.equal(roles.filter(r=>r==='狼人').length,1)
 assert.equal(roles.filter(r=>r==='平民').length,2)
 assert.equal(roles.filter(r=>r==='预言家').length,2)
 await all(p=>click(p,'move:0'));await same('夜间行动')
 const wolf=pages[roles.indexOf('狼人')],seer=pages[roles.indexOf('预言家')]
 const id=async p=>parseInt(await p.locator('[data-do=identity]').innerText())
 const wolfId=await id(wolf)
 await click(seer,'pick:'+wolfId);await click(seer,'move:'+wolfId)
 await wait(seer,'号 · 狼人')
 const seer2=pages[roles.lastIndexOf('预言家')]
 assert.equal(await seer2.getByText('号 · 狼人').count(),0)
 await click(seer2,'pick:0');await click(seer2,'move:0')
 await click(wolf,'pick:0');await click(wolf,'move:0')
 await same('昨夜是平安夜')
 console.log('night resolved')
 const byId={}
 for(const p of pages)byId[await id(p)]=p
 for(let i=0;i<5;i++){
   await h.waitForFunction(n=>document.querySelector('.phase p')?.textContent.split('→').length===n,5-i)
   const speaker=parseInt(await h.locator('.phase h2').innerText())
   await click(byId[speaker],'move:0')
 }
 await same('放逐投票')
 await snapshot(h,'vote')
 await all(async p=>{const v=p===wolf?0:wolfId;await click(p,'pick:'+v);await click(p,'move:'+v)})
 await same('被放逐')
 await same('好人阵营获胜')
 await snapshot(h,'won')
 await click(h,'again');await same('玩家 5/5')
 await same('预言家 × 2')
 assert.deepEqual(errors,[])
 console.log('5-player synchronized win and rematch OK')
} catch(e){
 console.log(errors)
 for(const [i,p] of pages.entries())if(p)console.log(i,(await p.locator('body').innerText({timeout:2000}).catch(()=>'' )).slice(0,220))
 throw e
}finally{await browser.close()}
