// Run against a local preview or supply the published URL.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const url=process.argv[2]||'http://127.0.0.1:4173/'
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling']})
const pages=[],errors=[]
const all=fn=>Promise.all(pages.map(fn))
const click=(p,k)=>p.locator('[data-do="'+k+'"]').click({timeout:10000})
const move=async(p,n)=>{await click(p,'pick:'+n);await click(p,'move:'+n)}
const wait=(p,t)=>p.getByText(t).first().waitFor({timeout:35000})
const same=t=>all(p=>wait(p,t))
async function page(link){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 pages.push(p)
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(link)
 return p
}
try{
 await mkdir('.tmp',{recursive:true})
 const host=await page(url)
 await click(host,'preset:6');await click(host,'create')
 const code=await host.locator('.roomCode strong').innerText()
 await Promise.all(Array.from({length:5},async()=>click(await page(url+'#'+code),'join')))
 await same('玩家 6/6');await click(host,'start');await same('第 1 局 · 确认身份')
 const table=await all(async p=>({p,role:await p.locator('.phase .info b').innerText(),id:parseInt(await p.locator('[data-do=identity]').innerText())}))
 const byRole=role=>table.filter(t=>t.role===role)
 const [a,b]=byRole('狼人'),[seer]=byRole('预言家'),[witch]=byRole('女巫'),[x,y]=byRole('平民')
 await all(p=>click(p,'move:0'));await same('夜间行动')
 await move(seer.p,a.id)
 for(const round of [1,2]){
   await move(a.p,x.id);await move(b.p,y.id)
   for(const {p} of [a,b]){
     await wait(p,'第 '+round+' 次重选')
     assert.equal(await p.locator('.seat:enabled').filter({hasText:'候选'}).count(),2)
     assert.equal(await p.locator('[data-do="pick:'+seer.id+'"]').count(),0)
   }
   await wait(seer.p,'号 · 狼人')
   for(const {p} of [seer,witch,x,y]){
     assert.equal(await p.locator('.phase').getByText('重选').count(),0)
     assert.equal(await p.locator('[data-do^="pick:"]').count(),0)
   }
   console.log('private revote',round,'OK')
 }
 await a.p.screenshot({path:'.tmp/wolf-vote.png',fullPage:true})
 await move(a.p,y.id);await move(b.p,y.id)
 await wait(witch.p,y.id+' 号遭到袭击')
 await move(witch.p,0)
 await same(y.id+' 号昨夜出局')
 assert.deepEqual(errors,[])
 console.log('6 players, two ties, final target synchronized through witch and dawn')
} finally {await browser.close()}
