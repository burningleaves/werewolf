import { Users, ScrollText, Swords, Crown, LogIn, X, Plus, Minus, Volume2, VolumeX, BookOpen, SlidersHorizontal, ChevronRight, Pencil, Moon, Sun, Eye, History, LogOut, Check, Copy, QrCode, Timer, RotateCcw, Vote, Shield, Mic, CirclePlus, Dices, ArrowRight, ChevronDown, CircleStop } from 'lucide'
import QRCode from 'qrcode'
import { names, roles, special, gods, wolfCount, preset, valid, adjust, count, allocated, cleanName } from './game.js'
import { connect } from './network.js'

const icons={Users,ScrollText,Swords,Crown,LogIn,X,Plus,Minus,Volume2,VolumeX,BookOpen,SlidersHorizontal,ChevronRight,Pencil,Moon,Sun,Eye,History,LogOut,Check,Copy,QrCode,Timer,RotateCcw,Vote,Shield,Mic,CirclePlus,Dices,ArrowRight,ChevronDown,CircleStop}
function icon(name,size=20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${icons[name].map(([tag,attr])=>'<'+tag+' '+Object.entries(attr).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')}</svg>`
}
const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(action,label,cls='',disabled=false,title='')=>`<button type="button" class="${cls}" data-do="${action}" ${disabled?'disabled':''} ${title?'aria-label="'+title+'" title="'+title+'"':''}>${label}</button>`
const primary=(a,t,i,off=false)=>btn(a,`<i></i>${i?icon(i,22):''}${t}<i></i>`,'primary',off)
const portrait=role=>`<span class="pic ${role}"></span>`
const descriptions={
  wolf:'每晚参与狼队袭击投票。白天发言阶段可以自爆，结束白天，不带人。',
  villager:'夜间无需操作。白天根据发言寻找狼人，投票放逐可疑玩家。',
  seer:'每晚查验一名未验过的其他玩家，得知对方是狼人还是好人。',
  witch:'解药、毒药各一瓶，每晚最多用一瓶。只有首夜可以自救，用完解药后不再得知袭击目标。',
  hunter:'被袭击、放逐或被其他猎人开枪带走时，可以开枪带走一人。被毒杀时不能开枪。',
  guard:'每晚守护一人免遭狼袭，可以自守，不能连续守同一人。守护与解药同时生效也能救人。',
  king:'参与狼队袭击，可自刀。被放逐、狼刀、开枪或白狼王带走时可开枪。自爆、被毒、殉情、决斗或狩猎出局时不能开枪。',
  white:'参与狼队袭击。白天发言时可自爆并带走另一名存活玩家，结算出局技能后结束白天。被放逐时不能带人。',
  beauty:'参与狼队袭击，之后可魅惑一人，不能连续两晚选同一人。自己出局时，被魅惑者跟随出局且不能发动出局技能。被骑士决斗时魅惑失效，不能自爆。',
  fool:'被放逐时自动翻牌留场，仍可发言，但不能再投票或被投票。受到其他致命技能时正常出局。',
  knight:'每局一次，可在首次放逐投票前的任意发言时段决斗一人。若对方是狼，对方出局且不能发动技能，立即结束白天。否则自己出局，白天继续。',
  grave:'从第二夜起，私下得知前一天被放逐者的阵营。没有人被放逐则没有新记录。可在「我的身份」回看。',
  elder:'每晚可禁言另一人，不能连续两晚选同一人。次日该玩家跳过普通发言和 PK 发言，仍能投票和用技能。',
  bear:'天亮时，若自己仍存活且左右最近的存活玩家中有狼，系统会公开宣布熊咆哮。多只熊按咆哮数量合并公布。',
  slayer:'从第二夜起，每晚可狩猎另一人。选中狼人则对方出局，选中好人则自己出局。免疫女巫的毒药。'
}
const inviteCode=location.hash.match(/^#(\d{6})$/)?.[1]||''
let tab=inviteCode?'join':'create', codeInput=inviteCode, nickname='', sound=true
let cfg={...preset(9),speech:60,time:30,win:'edge'}, state, busy='', offset=0, selected=null, toastTimer, audio, lock
try {nickname=localStorage.getItem('wolfName')||'';sound=localStorage.getItem('wolfSound')!=='0'}catch{}
const sheet=$('sheet')
const net=connect({update,status:message=>{busy=message;render()},notice,exit(reason){
  state=null;busy='';selected=null;sheet.close();lock?.release();lock=null
  history.replaceState(null,'',location.pathname+location.search)
  render();if(reason)notice(reason)
}})
function notice(text) {
  if(sheet.open){
    sheet.querySelector('.hint')?.remove()
    const hint=document.createElement('p');hint.textContent=text;hint.className='hint gold';sheet.querySelector('.line').after(hint);return
  }
  $('toast').textContent=text;$('toast').hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3400)
}
function chime() {
  if(!sound || !audio)return
  const oscillator=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime
  oscillator.frequency.value=660;oscillator.frequency.setValueAtTime(880,t+.14)
  gain.gain.setValueAtTime(.08,t);gain.gain.exponentialRampToValueAtTime(.001,t+.55)
  oscillator.connect(gain);gain.connect(audio.destination);oscillator.start();oscillator.stop(t+.56)
}
async function keepAwake(){
  if(!state||document.hidden||lock||!navigator.wakeLock)return
  try{lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>lock=null)}catch{}
}
document.addEventListener('visibilitychange',keepAwake)
function update(s) {
  const next=state?.seq!==s.seq
  if(next || s.move!==undefined)selected=null
  if(next) {
    const confirmingEnd=sheet.open && $('endPrompt') && s.match===state?.match && s.phase!=='lobby'
    if(s.phase==='over'||(!confirmingEnd&&!$('editName')))sheet.close()
    if(s.phase!=='lobby')chime()
  }
  const own=s.players.find(p=>p.id===s.me)
  if(state && state.players.find(p=>p.id===state.me)?.name!==own.name) {
    saveName(own.name)
    notice('昵称已更新')
  }
  state=s;offset=s.now-Date.now()
  keepAwake()
  render()
  if(next)window.scrollTo(0,0)
}
function modal(title,content) {
  sheet.innerHTML=`<div class="line"><h2>${title}</h2>${btn('close',icon('X'),'square',false,'关闭')}</div>${content}`
  if(!sheet.open)sheet.showModal()
  sheet.scrollTop=0
}
function rules() {
  modal('玩法说明',`<h3>每人一部手机</h3><p>由一人创建房间，其他人扫码或输入房间号。入房前可填写昵称，等人和对局时都可以点「修改昵称」，其他玩家会同步看到。人齐后房主开始游戏，系统随机发牌。请在线下或自己的语音通话里交流。</p>
    <p>房主也参与游戏。房主手机负责计时与同步，请保持网页在前台。断线后用原标签页刷新重连。</p>
    <h3>身份配置</h3><p>点击人数预设可直接套用推荐配置。每种身份都能单独增减，同一身份可以有多人。狼人和好人阵营各需至少一人。平民和各神职可设为零。</p><p>每位预言家独立查验，守卫各自遵守不能连续守同一人的限制。每位女巫各有一瓶解药和一瓶毒药，同时用药时各自消耗。多人重复毒杀只算一次出局。</p>
    <h3>发牌与重开</h3><p>每局开始时按当前配置重新洗牌，所有座位抽到同一种身份的机会相同。每局独立随机，可能连续抽到相同身份。刷新重连会恢复本局身份，不会重新发牌。</p>
    <h3>提前结束</h3><p>房主可在对局底部点「提前结束本局」。确认后立即停止计时，公开身份和已有记录，不判胜负。所有人留在房间里，可以再来一局。</p>
    <h3>昼夜流程</h3><p>狼队、预言家、守卫、禁言长老和猎魔人同时行动，然后狼美人魅惑、女巫用药。天亮后从随机座位开始依次发言。</p>
    <h3>狼队袭击</h3><p>最高票并列时，所有存活狼人只在并列目标中重新投票。再次平票就继续重选，每次重新计时。超时未投视为弃票，全员弃票则当晚不袭击。狼王可成为狼刀目标。</p>
    <p>发言期间，符合条件的玩家可直接在自己的手机上发动决斗或自爆。先提交的有效技能先结算。枪击可以连锁，开枪不公开猎人或狼王身份，所有出局技能结算后再判胜负。</p>
    <h3>投票与 PK</h3><p>白天放逐和 PK 复投都由房主点击「开始投票」后才计时。房主可以提前结束发言，也可以等轮流发言结束后继续讨论。房主出局后仍负责开启投票。</p>
    <p>存活玩家每轮一票，不能投自己。全部提交或倒计时结束后公开票型。超时视为弃票或不行动。最高票并列时由平票者发言，其余人复投。再次平票、全员同票或全员弃票则无人出局。</p>
    <h3>胜利条件</h3><p>淘汰所有狼人，好人获胜。屠边模式下狼人淘汰全部平民或全部神职即可获胜。开局人数为零的类别不参与屠边判定。屠城模式下狼人须淘汰全部好人。双方同时出局判好人胜。</p>
    <h3>角色图鉴</h3>${Object.keys(names).map(g=>roleInfo(g)).join('')}`)
}
const roleInfo=g=>`<div class="info">${portrait(g)}<div><b>${names[g]}</b><p>${descriptions[g]}</p></div></div>`
function tools(){
  $('tools').innerHTML=btn('sound',icon(sound?'Volume2':'VolumeX'),'tool',false,sound?'关闭提示音':'开启提示音')+
    btn('rules',icon('BookOpen',18)+'玩法说明','tool')+(state?btn('exit',icon('LogOut',18),'tool',false,'离开房间'):'')
}
let draft,category=0
const groups=[['基础身份',roles.slice(0,6)],['特殊狼人',special],['进阶神职',gods.slice(4)]]
function stepper(c,key) {
  const one=n=>btn('step:'+key+':'+n,icon(n>0?'Plus':'Minus',18),'step',adjust(c,key,n)===c,(n>0?'增加':'减少')+(key==='total'?'玩家人数':names[key]))
  return '<div class="stepper">'+one(-1)+'<strong>'+(key==='total'?c.total:count(c,key))+'</strong>'+one(1)+'</div>'
}
function roleGrid(c,editing=false) {
  const used=allocated(c), diff=c.total-used
  const wolves=wolfCount(c)
  const error=diff>0?'还差 '+diff+' 人':diff<0?'多出 '+(-diff)+' 人':wolves<1?'请至少配置 1 名狼队成员':wolves>=c.total?'请至少配置 1 名好人':''
  const remedy=diff>0?btn('fill','补为平民','link'):diff<0 && !editing && used<=18?btn('resize','改为 '+used+' 人局','link'):''
  const tabs=groups.map(([title,group],i)=>btn('category:'+i,title+' · '+group.reduce((n,k)=>n+count(c,k),0),i===category?'on':'')).join('')
  const cards=groups[category][1].map(role=>'<div class="faction '+role+'Row'+(count(c,role)?'':' unused')+'">'+portrait(role)+btn('describe:'+role,'<b>'+names[role]+'</b>','describe',false,'查看'+names[role]+'技能')+stepper(c,role)+'</div>').join('')
  const pack=category===1?'<div class="packTotal"><b>狼队共 '+wolves+' 人</b>'+btn('baseRoles','调整普通狼'+icon('ChevronRight',14),'link')+'</div>':''
  const extra=roles.slice(6).filter(role=>count(c,role)).map(role=>names[role]+' × '+count(c,role)).join(' · ')
  return '<div class="line allocation"><h3>'+icon('Swords')+'身份配置 <span class="'+(error?'warn':'')+'">'+used+' / '+c.total+'</span></h3>'+
    btn('resetRoles',icon('RotateCcw',14)+'恢复推荐','link')+'</div><div class="options categories">'+tabs+'</div><div class="factions">'+cards+pack+'</div>'+
    (extra?'<p class="extras">'+extra+'</p>':'')+
    (error?'<div class="line imbalance" role="status">'+error+remedy+'</div>':wolves*2>=c.total?'<p class="imbalance">狼人已占半数或更多，建议减少狼人以平衡对局。</p>':'')
}
function config() {
  return '<label class="hostName">'+icon('Pencil',17)+'我的昵称'+nameInput()+'</label>'+
    '<div class="line"><h3>'+icon('Users')+'玩家人数</h3>'+stepper(cfg,'total')+'</div>'+
    '<div class="options presets">'+[6,8,9,10,12].map(n=>btn('preset:'+n,n+' 人',cfg.total===n?'on':'',false,n+' 人推荐配置')).join('')+'</div>'+
    '<div class="divider"></div>'+roleGrid(cfg)+
    btn('settings',icon('SlidersHorizontal')+'对局设置<span>发言 '+cfg.speech+' 秒 · '+(cfg.win==='edge'?'屠边':'屠城')+'</span>'+icon('ChevronRight',16),'settings')+
    primary('create','创建房间','Crown',!valid(cfg))
}
function editRoles() {
  const html=roleGrid(draft,true)+primary('applyRoles','保存并同步','Check',!valid(draft))
  if(sheet.open && $('draft')) $('draft').innerHTML=html
  else modal('调整身份','<div id="draft">'+html+'</div>')
}
function changeRoles(a,k,v){
  const c=state?draft:cfg
  let next=c
  if(a==='category')category=+k
  if(a==='preset'||a==='resetRoles'){category=0;next={...c,...preset(a==='preset'?+k:c.total)}}
  if(a==='step')next=adjust(c,k,+v)
  if(a==='fill')next={...c,villagers:c.villagers+c.total-allocated(c)}
  if(a==='resize')next={...c,total:allocated(c)}
  if(state) {draft=next;editRoles()}
  else {cfg=next;render()}
}
function lineup(c) {
  return roles.filter(r=>count(c,r)).map(r=>names[r]+' × '+count(c,r)).join(' · ')
}
function settings() {
  const choice=(k,label,values)=>`<h3>${label}</h3><div class="options">${values.map(([val,txt])=>btn('set:'+k+':'+val,txt,cfg[k]===val?'on':'')).join('')}</div>`
  const seconds=ns=>ns.map(n=>[n,n+' 秒'])
  modal('对局设置',choice('speech','每人发言时长',seconds([30,60,90,120]))+
    choice('time','夜间行动与投票时长',seconds([20,30,45,60]))+
    choice('win','狼人获胜条件',[['edge','屠边'],['all','屠城']])+
    '<p>'+(cfg.win==='edge'?'淘汰全部平民或全部神职，未配置的类别不计。':'淘汰全部好人。')+'魅惑和用药各另计 20 秒。</p>'+primary('close','完成','Check'))
}
const nameInput=(name=nickname,editing=false)=>`<input id="${editing?'editName':'nickname'}" aria-label="我的昵称" placeholder="${editing?'输入昵称，最多 10 个字':'选填，默认使用座位号'}" autocomplete="nickname" enterkeyhint="done" maxlength="10" value="${esc(name)}">`
function home(){
  return `<div class="tabs">${btn('createTab',icon('CirclePlus')+'创建房间',tab==='create'?'active':'')}${btn('joinTab',icon('LogIn')+'加入房间',tab==='join'?'active':'')}</div>
    ${tab==='create'?config():`<form id="join"><label>房间号<input id="code" type="text" inputmode="numeric" maxlength="6" value="${esc(codeInput)}" placeholder="输入 6 位房间号" autocomplete="off"></label>
    <label>我的昵称${nameInput()}</label>${primary('join','加入房间','LogIn')}</form>`}`
}
function roster(s,select=false) {
  const n=s.phase==='lobby'?s.config.total:s.players.length
  return `<div class="roster">${Array.from({length:n},(_,i)=>{
    const id=i+1,p=s.players.find(p=>p.id===id)
    if(!p)return '<span class="seat empty">'+icon('Users',17)+id+'号待加入</span>'
    const edit=s.me===id || (s.phase==='lobby' && s.me===1)
    const target=select && s.options.includes(id)
    const tag=s.phase==='over'?names[p.role]:!p.alive?'出局':s.wolfTie?.includes(id)?'候选':!p.online?'离线':p.role==='fool'?'白痴':s.muted?.includes(id)?'禁言':id===s.me?'我':s.pack?.includes(id)?'同伴':id===1?'房主':''
    const label='<span>'+id+'号 <em>'+tag+'</em></span><b>'+esc(p.name)+'</b>'
    return btn(target?'pick:'+id:id===s.me?'mySeat':'kick:'+id,label,'seat '+(!p.alive?'dead ':'')+(selected===id||s.order?.[0]===id?'on ':'')+(s.me===id?'self':''),!target&&!edit)
  }).join('')}</div>`
}
function lobby(s){
  const c=s.config, host=s.me===1, ready=s.players.length===c.total&&s.players.every(p=>p.online)
  return `<div class="roomCode"><small>房间号</small><strong>${s.code}</strong>${btn('invite',icon('QrCode')+'邀请好友','soft')}</div>
    <div class="line setup"><span>${s.match>1?'第 '+s.match+' 局 · ':''}${c.total} 人 · ${c.win==='edge'?'屠边':'屠城'} · 发言 ${c.speech} 秒</span>${host?btn('editRoles',icon('Pencil',14)+'调整身份','link'):''}</div>
    <p class="lineup">${lineup(c)}</p>
    <div class="line"><h3>${icon('Users')}玩家 ${s.players.length}/${c.total}</h3>${btn('rename',icon('Pencil',15)+'修改昵称','link')}</div>
    ${roster(s)}<p class="center">${host?'请保持房主页面在前台，点击其他座位可移出玩家。':'请保持页面开启，等待房主开始游戏。'}</p>
    ${host?primary('start',ready?'开始游戏':'等待玩家到齐','Dices',!ready):''}`
}
function invite() {
  const url=location.href.split('#')[0]+'#'+state.code
  modal('邀请好友',`<div class="center"><canvas id="qr"></canvas><h2>${state.code}</h2><p>用手机扫码，或在加入房间时输入房间号。</p></div>${primary('copy','复制邀请链接','Copy')}`)
  QRCode.toCanvas($('qr'),url,{width:216,margin:2})
}
const phaseNames={deal:'确认身份',night:'夜间行动',charm:'狼美人魅惑',witch:'女巫用药',dawn:'天亮了',talk:'轮流发言',waitVote:'等待投票',vote:'放逐投票',result:'投票结果',shot:'开枪选择',shotResult:'开枪结果',event:'白天技能',over:'对局结束'}
const skillLabels={duel:'发起决斗',drag:'自爆带人',explode:'自爆'}
function selectSkill(id) {
  if(!state.skill)return
  const title=skillLabels[state.skill]
  if(state.skill!=='explode' && !id) {
    const targets=state.players.filter(p=>p.alive&&p.id!==state.me)
    return modal(title,'<p>选择目标后需再次确认。</p><div class="roster">'+targets.map(p=>btn('target:'+p.id,p.id+' 号<b>'+esc(p.name)+'</b>','seat')).join('')+'</div>')
  }
  const target=id?state.players.find(p=>p.id===id):null
  modal(title+(target?' · '+id+' 号':''),'<p>'+descriptions[state.role]+'</p>'+
    primary('activate:'+(id||0),'确认'+title,'Swords')+btn('close','取消','link cancel'))
}
function privateInfo(s) {
  const info=s.pack?'狼队成员：'+s.pack.join('、')+' 号':s.role==='witch'?'解药 '+Number(s.save)+' · 毒药 '+Number(s.poison):s.checks.map(t=>t.id+'号 '+(t.wolf?'狼人':'好人')).join(' · ')
  return roleInfo(s.role)+(info?'<p class="gold">'+info+'</p>':'')
}
function voteSummary(votes) {
  const counts=new Map()
  for(const [,id] of votes) counts.set(id,(counts.get(id)||0)+1)
  return [...counts.entries()].sort((a,b)=>b[1]-a[1]).map(([id,n])=>(id?id+'号':'弃票')+' '+n+' 票').join('　')
}
function play(s) {
  const {phase,options,role,move}=s
  const own=s.players.find(p=>p.id===s.me)
  const night=['night','charm','witch','deal'].includes(phase)
  let body='', choose=false, action=''
  const confirmed=move!==undefined
  if(phase==='deal')body=privateInfo(s)+`<p>请勿展示给他人 · 已确认 ${s.done}/${s.required}</p>`+primary('move:0',confirmed?'等待其他玩家':'确认身份','Check',confirmed)
  else if(phase==='talk'||phase==='waitVote'){
    const host=s.me===1
    if(phase==='talk'){
      body=`<h2>${s.order[0]} 号正在${s.tied.length?' PK ':''}发言</h2><p>剩余发言顺序 · ${s.order.join(' → ')} 号</p>`+
        (options.length?primary('move:0','结束我的发言','Mic'):'')+
        (host?btn('startVote',icon('Vote',18)+'开始投票','soft skill'):'')
    }else{
      body='<h2>'+(host?'讨论结束后请开始投票':'等待房主开始投票')+'</h2>'+
        (s.tied.length?'<p>PK 候选人 · '+s.tied.join('、')+' 号</p>':'')+
        (host?primary('startVote','开始投票','Vote'):'')
    }
    if(s.skill)body+=btn('skill',icon('Swords',18)+skillLabels[s.skill],'soft skill')
  }else if(phase==='dawn')body='<h2>'+(s.dead.length?s.dead.join('、')+' 号昨夜出局':'昨夜是平安夜')+'</h2>'+(s.announcements||[]).map(t=>'<p class="gold">'+t+'</p>').join('')
  else if(phase==='event')body='<h2>'+s.event+'</h2>'
  else if(phase==='result')body='<h2>'+s.result.text+'</h2><p class="gold">'+voteSummary(s.result.votes)+'</p><p>'+s.result.votes.map(([a,b])=>a+'号 → '+(b?b+'号':'弃票')).join('　')+'</p>'
  else if(phase==='shotResult')body='<h2>'+s.shotText+'</h2>'
  else if(phase==='over')body=s.endedEarly
    ?'<h2>本局已提前结束</h2><p>未判胜负。全部身份和已有记录已公开。</p>'
    :'<h2>'+s.winner+'阵营获胜</h2><p>全部身份已揭晓，可查看完整复盘。</p>'
  else {
    if(phase==='vote'){
      action='投票'
      body=`<p>${s.tied.length?'PK 候选：'+s.tied.join('、')+' 号 · ':''}已投票 ${s.done}/${s.required}</p>`
    }else if(phase==='shot') {action='开枪';body='<p>'+s.shooter+' 号可以开枪</p>'}
    else if(phase==='charm' && role==='beauty' && own.alive){
      action='魅惑'
      body='<p>'+(s.charm?'上次魅惑 '+s.charm+' 号，本晚不能重复选择':'可选择一人跟随你出局')+'</p>'
    }
    else if(phase==='witch' && role==='witch' && own.alive){
      action='使用毒药'
      body='<p>'+(s.save?s.kill?s.kill+' 号遭到袭击'+(s.kill===s.me&&s.day>1?'，今夜不可自救':''):'今晚无人被袭击':'解药已用完，无法得知袭击目标')+' · 毒药 '+Number(s.poison)+'</p>'
    }else if(phase==='night'){
      action=s.pack?'袭击':{seer:'查验',guard:'守护',elder:'禁言',slayer:'狩猎'}[role]
      if(own.alive && s.pack)body='<p>狼队：'+s.pack.join('、')+' 号</p>'
      if(s.wolfTie)body+=`<h2>袭击平票 · 第 ${s.wolfRevotes} 次重选</h2><p class="gold">候选：${s.wolfTie.join('、')} 号 · 已投票 ${s.done}/${s.required}</p>`
      if(role==='guard' && s.lastGuard)body='<p>上一晚守护了 '+s.lastGuard+' 号</p>'
      if(role==='elder' && s.lastMute)body='<p>上一晚禁言了 '+s.lastMute+' 号</p>'
      if(role==='slayer' && s.day===1)body='<p>从第二晚开始可以狩猎</p>'
      if(role==='grave')body='<p>已放逐玩家的阵营记录</p>'
    }
    if(s.checks.length && night)body+='<p class="gold">'+s.checks.map(c=>c.id+'号 · '+(c.wolf?'狼人':'好人')).join('　')+'</p>'
    if(options.length) {
      choose=options.some(n=>n>0)
      if(choose)body+='<h3>请选择'+action+'目标</h3>'
    }else body+='<h3>'+(confirmed?'已提交 · '+(move===0?phase==='vote'?'弃票':'不行动':move===-1?'使用解药':action+' '+move+' 号'):!own.alive?'已出局，正在观战':phase==='vote'?own.role==='fool'?'翻牌后失去投票权':'PK 候选人无需投票':'请等待其他玩家行动')+'</h3>'
  }
  const controls=(['night','charm','witch','shot','vote'].includes(phase)&&options.length)?
    `<div class="options">${btn('pick:0',phase==='vote'?'弃票':'不行动',selected===0?'on':'')}${options.includes(-1)?btn('pick:-1','解药救 '+s.kill+' 号',selected===-1?'on':''):''}</div>
     ${primary('move:'+selected,selected===null?'确认选择':selected===0?phase==='vote'?'确认弃票':'确认不行动':selected===-1?'确认使用解药':'确认'+action+' '+selected+' 号','Check',selected===null)}`:''
  const period=phase==='deal'?'第 '+(s.match??1)+' 局':'第 '+s.day+(night?' 夜':' 天')
  return `<div class="line"><h3>${icon(night?'Moon':'Sun')}${period} · ${s.tied?.length&&phase==='vote'?'PK 投票':phaseNames[phase]}</h3>${s.end?'<span class="clock">'+icon('Timer',17)+'<b id="timer"></b></span>':''}</div>
    <div class="phase">${body}</div>
    <div class="line myName"><span>${s.me} 号 · ${esc(own.name)}</span>${btn('rename',icon('Pencil',15)+'修改昵称','link')}</div>
    ${roster(s,choose)}${controls}
    <div class="line footer">${btn('identity',icon('Eye',17)+s.me+' 号 · 我的身份','link')}${btn('log',icon('History',17)+(phase==='over'?'完整复盘':'对局记录'),'link')}</div>
    ${s.me===1&&phase!=='over'?btn('endPrompt',icon('CircleStop',17)+'提前结束本局','endMatch'):''}
    ${phase==='over'&&s.me===1?primary('again','再来一局','RotateCcw'):phase==='over'?'<p class="center">等待房主开启下一局</p>':''}`
}
function tick(){if($('timer')&&state)$('timer').textContent=Math.max(0,Math.ceil((state.end-Date.now()-offset)/1000))+' 秒'}
setInterval(tick,200)
function render(){
  tools()
  document.body.classList.toggle('playing',!!state)
  $('screen').innerHTML=(busy?'<div class="busy">'+esc(busy)+' '+btn('exit','取消','link')+'</div>':'')+
    (state?state.phase==='lobby'?lobby(state):play(state):busy?'':home())
  tick()
}
function saveName(value){
  nickname=cleanName(value)
  try{localStorage.setItem('wolfName',nickname)}catch{}
}
document.addEventListener('input',e=>{
  if(e.target.id==='nickname')nickname=e.target.value
})
function submit(type,values={}) {net.send({type,seq:state.seq,...values})}
document.addEventListener('submit',e=>{e.preventDefault();$(e.target.id).querySelector('.primary')?.click()})
document.addEventListener('click',async e=>{
  const b=e.target.closest('button[data-do]')
  if(!b||b.disabled)return
  if(!audio && window.AudioContext)audio=new AudioContext()
  if(audio?.state==='suspended')audio.resume().catch(()=>{})
  const [a,k,v]=b.dataset.do.split(':')
  switch(a){
    case 'rules':return rules()
    case 'close':return sheet.close()
    case 'sound':
      sound=!sound;tools();chime()
      try{localStorage.setItem('wolfSound',sound?'1':'0')}catch{}
      return notice(sound?'提示音已开启':'提示音已关闭')
    case 'createTab':case 'joinTab':
      if($('code'))codeInput=$('code').value
      tab=a==='createTab'?'create':'join';break
    case 'baseRoles':return changeRoles('category',0)
    case 'category':case 'preset':case 'resetRoles':case 'step':case 'fill':case 'resize':return changeRoles(a,k,v)
    case 'describe':return modal('身份技能',roleInfo(k)+(state?primary('backRoles','返回配置','ArrowRight'):''))
    case 'backRoles':return editRoles()
    case 'skill':return selectSkill()
    case 'target':return selectSkill(+k)
    case 'activate':sheet.close();return submit('skill',{value:+k})
    case 'editRoles':draft=state.config;return editRoles()
    case 'applyRoles':
      if(!valid(draft))return
      cfg=draft;sheet.close();return submit('configure',{config:draft})
    case 'settings':return settings()
    case 'set':cfg[k]=k==='win'?v:+v;render();return settings()
    case 'create':
      saveName($('nickname').value)
      if(valid(cfg))net.create(cfg,nickname);return
    case 'join':
      codeInput=$('code').value.trim();saveName($('nickname').value)
      if(!/^\d{6}$/.test(codeInput))return notice('请输入 6 位数字房间号')
      return net.join(codeInput,nickname)
    case 'mySeat':case 'rename':{
      const me=state.players.find(p=>p.id===state.me)
      modal('修改昵称 · '+me.id+' 号','<form id="rename">'+nameInput(me.name,true)+
        '<p>最多 10 个字，保存后所有玩家都能看到。'+(state.end?'对局计时继续。':'')+'</p>'+primary('saveName','保存','Check')+'</form>')
      $('editName').focus();$('editName').select();return
    }
    case 'saveName':{
      const name=cleanName($('editName').value)
      if(!name)return notice('请填写昵称')
      sheet.close()
      if(name===state.players.find(p=>p.id===state.me).name)return
      return submit('name',{name})
    }
    case 'invite':return invite()
    case 'copy':{
      const url=location.href.split('#')[0]+'#'+state.code
      try{await navigator.clipboard.writeText(url);sheet.close();notice('邀请链接已复制')}
      catch{modal('长按复制邀请链接','<input readonly value="'+esc(url)+'">')}return
    }
    case 'endPrompt':
      return modal('提前结束本局？','<p id="endPrompt">本局不判胜负，所有人都能查看身份和已有记录。保留房间，可以再来一局。</p>'+
        '<div class="endActions">'+btn('close','继续游戏','soft')+btn('endMatch','确认结束','soft')+'</div>')
    case 'endMatch':sheet.close();return submit('endMatch')
    case 'exit':
      if(!state)return net.leave()
      if(state.me===1 && !['lobby','over'].includes(state.phase)) {
        return modal('房间管理','<p>提前结束本局可保留房间。解散房间会让所有玩家退出。</p>'+
          primary('endPrompt','提前结束本局','CircleStop')+btn('disband','解散房间','endMatch'))
      }
      // Lobby and results already have no active match.
    case 'disband':
      return modal(state.me===1?'解散房间？':'离开房间？','<p>'+(state.me===1?'所有玩家都会离开，当前对局将结束。':state.phase==='lobby'||state.phase==='over'?'确定要离开当前房间吗？':'对局中离开后无法重新入座，之后的操作将自动跳过。')+'</p>'+primary('leave','确认离开','LogOut'))
    case 'leave':return net.leave()
    case 'kick':return modal('移出 '+k+' 号玩家？',primary('remove:'+k,'确认移出','LogOut'))
    case 'remove':sheet.close();return submit('kick',{id:+k})
    case 'start':case 'again':case 'startVote':return submit(a)
    case 'pick':selected=+k;break
    case 'move':return submit('move',{value:+k})
    case 'identity':return modal('我的身份 · '+state.me+' 号',privateInfo(state)+'<h3>本局配置</h3><p>'+lineup(state.config)+'</p>')
    case 'log':return modal('对局记录',state.log.map(l=>'<p>第 '+l.day+' 轮　'+esc(l.text)+'</p>').join('')||'<p>暂无公开记录</p>')
  }
  render()
})
if(!net.resume(inviteCode)) render()
