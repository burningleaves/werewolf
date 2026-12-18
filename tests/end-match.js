// Run with a local preview or supply the published URL as the first argument.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const url=process.argv[2]||'http://127.0.0.1:4173/'
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling']})
const pages=[],errors=[]
const all=fn=>Promise.all(pages.map(fn))
const click=(p,key)=>p.locator('[data-do="'+key+'"]:visible').click({timeout:10000})
const same=text=>all(p=>p.getByText(text).first().waitFor({timeout:35000}))
async function page(link){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 pages.push(p)
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(link)
 return p
}
try{
 await mkdir('.tmp',{recursive:true})
 const h=await page(url)
 await click(h,'preset:6');await click(h,'step:total:-1');await click(h,'resetRoles')
 await click(h,'create')
 const code=await h.locator('.roomCode strong').innerText()
 await Promise.all([1,2,3,4].map(async()=>click(await page(url+'#'+code),'join')))
 await same('玩家 5/5')
 await click(h,'start');await same('第 1 局 · 确认身份')
 for(const p of pages.slice(1))assert.equal(await p.locator('[data-do=endPrompt]').count(),0)
 await click(h,'endPrompt')
 await h.screenshot({path:'.tmp/end-prompt.png'})
 await h.getByRole('button',{name:'继续游戏'}).click()
 await all(p=>click(p,'move:0'));await same('夜间行动')
 await click(pages[1],'identity')
 await click(h,'exit');await h.locator('dialog [data-do=endPrompt]').click();await click(h,'endMatch')
 await same('本局已提前结束')
 async function verifyOver(p){
   assert.equal(await p.locator('dialog[open],#timer,[data-do=endPrompt]:visible').count(),0)
   assert.equal((await p.locator('.seat em').allTextContents()).filter(Boolean).length,5)
   assert.equal(await p.locator('.phase').getByText('阵营获胜').count(),0)
 }
 await all(verifyOver)
 await h.screenshot({path:'.tmp/early-over.png'})
 await click(pages[1],'log')
 await pages[1].getByText('房主提前结束本局，未判胜负').waitFor()
 await h.reload();await same('本局已提前结束')
 await verifyOver(h)
 await click(h,'again');await same('玩家 5/5')
 await all(async p=>assert.equal(await p.locator('.roomCode strong').innerText(),code))
 await click(h,'start');await same('第 2 局 · 确认身份')
 await all(p=>click(p,'move:0'));await same('夜间行动')
 await click(h,'endPrompt');await click(h,'endMatch');await same('本局已提前结束')
 await all(verifyOver)
 assert.deepEqual(errors,[])
 console.log('5 players: cancel, both host controls, review, reload, same-room rematch and second early end OK')
} finally {await browser.close()}
