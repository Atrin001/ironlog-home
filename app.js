import {catalog,presets,ratings} from './catalog.js';
import {clone,fresh,uid,modes,exercise,variant,start,slots,swap,total,effort,coach,merge} from './engine.js';
import {draw,animate} from './motion.js';

const $=q=>document.querySelector(q), main=$('main'), dialog=$('dialog');
const esc=s=>String(s??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const paths={
 logo:'M2 11 12 3 22 11 M5 9V21H19V9 M9 12V17 M15 12V17 M9 14.5H15',
 Train:'M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12',
 Library:'M3 4h6q3 0 3 3 0-3 3-3h6v15h-6q-3 0-3 2-1-2-3-2H3z M12 7v14',
 History:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
 Coach:'M14 2 4 14h7l-1 8 10-13h-7z',
 settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 timer:'M12 6a8 8 0 1 1 0 16 8 8 0 1 1 0-16M9 2h6m-3 0v4m0 8 3-4m3-2 2-2',
 edit:'M4 16 16 4q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4',
 close:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',play:'M7 4v16l13-8z',check:'M4 12l5 5L20 6'
};
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="${k==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const btn=(a,t,cls='',value='',label='')=>`<button type="button" class="${cls}" data-a="${a}" data-v="${esc(value)}" ${label?`aria-label="${esc(label)}"`:''}>${t}</button>`;
const ib=(a,k,title,v)=>btn(a,icon(k),'icon',v,title);
const thumb=id=>catalog[id]?`<canvas class="thumb" aria-hidden="true" data-id="${esc(id)}"></canvas>`:icon('Train');
const small=t=>`<small>${t}</small>`;
const fmt=(time,options={month:'short',day:'numeric',year:'numeric'})=>new Date(time).toLocaleDateString('en-US',options);
const seconds=n=>`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;
const stats=r=>`${r.moves.length} exercises · ${total(r)} sets`;
const unit=m=>exercise(m.exerciseId).timed?'sec':'reps';
const rx=(m,count=m.sets)=>`${count} × ${m.min}${m.min===m.max?'':'–'+m.max} ${unit(m)}${/per (side|leg|arm|wrist)/i.test(exercise(m.exerciseId).guide)?' per side':''}`;
const summary=(e,timed)=>`${e.amount} ${timed?'sec':'reps'}${e.load?' · '+e.load+' kg':''}${e.rir>=0?' · '+e.rir+' RIR':effort(e)?' · '+effort(e)+'/5 '+ratings[effort(e)-1].label:''}`;
const key='ironlog-home-1', read=k=>JSON.parse(localStorage.getItem(k)||'null');
let db=read(key)||fresh(),prefs={volume:65,vibration:true,auto:true,awake:true,...read(key+'-prefs')};
let page='Train',draft,picker,current=0,modeIndex,mode,cleanup,toastId,suggestions,imported,chosenDate,libraryFilter='All';
let deadline=Number(localStorage.getItem(key+'-rest')),alarmDone=false,ctx,gain,tone,buffer,wakeLock;
const alertAudio=fetch('./rest_alarm.wav').then(r=>r.arrayBuffer()).catch(()=>null);
let saved=localStorage.getItem(key);
function save(){
  try{
    if(localStorage.getItem(key)!==saved)throw Error('Another tab changed your log. Reload before continuing.');
    const data=JSON.stringify(db);localStorage.setItem(key,data);saved=data;
  }catch(err){
    db=JSON.parse(saved||'null')||fresh();
    alert(err.name==='QuotaExceededError'?'Storage is full. This change was not saved. Export a backup.':err.message);
    throw err;
  }
}
function toast(text){
  $('#toast').textContent=text;clearTimeout(toastId);toastId=setTimeout(()=>$('#toast').textContent='',3200);
}
function paintThumbs(){
  document.querySelectorAll('.thumb').forEach(canvas=>draw(canvas,catalog[canvas.dataset.id],1,1,true));
}
window.addEventListener('resize',paintThumbs);
function close(){
  cleanup?.();cleanup=null;dialog.close();dialog.innerHTML='';
}
dialog.oncancel=e=>{e.preventDefault();close()};
function modal(title,content){
  cleanup?.();cleanup=null;
  dialog.innerHTML=`<div class="modalHead spread"><h2 id="modalName">${esc(title)}</h2>${ib('close','close','Close')}</div><div class="modalBody stack">${content}</div>`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;paintThumbs();
}
function render(keep=false){
  const y=window.scrollY;close();
  $('.top').innerHTML=btn('nav',icon('logo')+'IronLog <span>Home</span>','brand','Train')+ib('timer','timer','Rest timer')+ib('settings','settings','Settings and backups');
  $('nav').innerHTML=['Train','Library','Coach','History'].map(k=>btn('nav',icon(k)+k,(page===k||k==='Train'&&['Edit','Session','Pick'].includes(page))?'active':'',k)).join('');
  main.className=page==='Train'||page==='Library'||page==='Pick'?'':'narrow';
  main.innerHTML=({Train:home,Library:library,Coach:coaching,History:historyPage,Edit:editor,Pick:library,Session:session})[page]();
  if(page==='Library'||page==='Pick')listMoves();
  if(page==='Session')refreshLevel();
  paintThumbs();updateClock();syncWake();
  window.scrollTo(0,keep?y:0);
}
function go(next){
  if((page==='Edit'||page==='Pick'&&picker?.from==='Edit')&&draft&&!confirm('Leave without saving this workout day?'))return;
  draft=picker=null;page=next==='Train'&&db.active?'Session':next;libraryFilter='All';chosenDate=null;render();
}
const schedule=['home-push','','home-pull','','home-legs','home-abs-conditioning',''];
const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const dayName=r=>r.id==='home-extra'?'Friday · Lighter option':weekdays[schedule.indexOf(r.id)]||'Any day';
function home(){
  const today=new Date(),date=n=>new Date(today.getFullYear(),today.getMonth(),today.getDate()+n);
  const plan=d=>db.routines.find(r=>r.id===schedule[d.getDay()])||(d.getDay()===5?db.routines.find(r=>r.id==='home-extra'):null);
  const logged=d=>db.history.filter(s=>fmt(s.finished)===fmt(d));
  const selected=chosenDate??0;
  let day=date(selected),r=plan(day);
  if(chosenDate==null)for(let n=0;n<=7;n++){
    day=date(n);r=plan(day);
    if(r&&(!logged(day).some(s=>s.routine.id===r.id||day.getDay()===5&&s.routine.id==='home-extra')))break;
  }
  const week=Array.from({length:7},(_,i)=>{
    const offset=i-today.getDay(),d=date(offset);
    return btn('date',`${weekdays[i].slice(0,3)}<b>${d.getDate()}</b><i></i>`,`${selected===offset?'chosen ':''}${logged(d).length?'completed':plan(d)?'planned':''}`,offset,fmt(d));
  }).join('');
  const weekLog=db.history.filter(s=>s.finished>=date(-today.getDay()).getTime()&&s.finished<date(7-today.getDay()).getTime());
  const hero=db.active?`<div class="eyebrow">In progress</div><h2>${esc(db.active.routine.name)}</h2><p>${db.active.entries.length} sets logged</p>`:
    `<div class="eyebrow">${chosenDate!=null?'Plan':+day===+date(0)?'Today':'Up next'} · ${weekdays[day.getDay()]}</div><h2>${r?esc(r.name):'Rest day'}</h2><div class="small">${r?stats(r):'Time to recover'}</div>`;
  return `<div class="columns"><div class="stack">
    <div class="spread"><h1>Training</h1><span class="muted">${fmt(today,{weekday:'short',month:'short',day:'numeric'})}</span></div>
    <div class="week">${week}</div>
    <div class="hero"><div>${hero}</div>${db.active?btn('resume','Resume workout','primary'):r?btn('choose',icon('play')+'Start workout','primary',db.routines.indexOf(r)):btn('nextday','Next workout','primary')}</div>
    <div class="panel spread">${[[weekLog.length,'Workouts'],[weekLog.reduce((a,s)=>a+s.entries.length,0),'Sets'],[Math.round(weekLog.reduce((a,s)=>a+s.finished-s.started,0)/60000),'Minutes']].map(([n,k])=>`<div class="stat"><b>${n}</b><span class="small">${k}</span></div>`).join('')}</div>
    <div class="spread small"><span>This week</span>${btn('nav','View history','text','History')}</div>
    </div><div class="stack tight">
    <div class="spread"><h2>Weekly plan</h2>${btn('edit',icon('plus')+'New day','text',-1)}</div>
    ${db.routines.map((r,i)=>({r,i})).sort((a,b)=>a.r.id==='home-extra'&&b.r.id===schedule[5]?1:b.r.id==='home-extra'&&a.r.id===schedule[5]?-1:0).map(({r,i})=>`<div class="row item">${btn('choose',thumb(r.moves[0]?.exerciseId)+`<span><span class="eyebrow">${dayName(r)}</span>${esc(r.name)}${small(stats(r))}</span>`,'left plain',i)}${ib('edit','edit','Edit '+r.name,i)}</div>`).join('')}
    <p class="small">Recover on Monday, Wednesday and Saturday. Choose one Friday workout.</p>
    </div></div>`;
}
function choose(i,m='Full'){
  modeIndex=i;mode=m;
  const r=variant(db.routines[i],m);
  modal(r.name,`<p class="muted">${esc(r.description)}</p><div class="fieldGrid" style="grid-template-columns:1fr 1fr">${modes.map(k=>btn('mode',k,k===m?'on':'',k)).join('')}</div>
    <p class="small">${['All planned sets and reps','Same sets with about two thirds of the reps or seconds','First five moves with up to two sets each','All moves with up to two easy sets each'][modes.indexOf(m)]}</p>
    ${db.active?btn('resume','Resume active workout','primary'):btn('begin','Start '+m.toLowerCase()+' workout','primary')}
    <div class="spread"><b>${stats(r)}</b>${btn('edit','Edit day','text',i)}</div>
    ${r.moves.map(m=>moveRow(m.exerciseId,rx(m)+' · '+m.rest+'s rest')).join('')}`);
}
function moveRow(id,detail,action='guide',value=id,extra=''){
  return `<div class="item row">${btn(action,thumb(id)+`<span>${esc(exercise(id).name)}${small(esc(detail))}</span>`,'plain left',value)}${extra}</div>`;
}
function guide(id,back=false){
  const e=exercise(id), pick=page==='Pick';
  modal(e.name,`${e.steps?`<div class="stack tight motion">
    <div class="spread small"><span>${e.caption}</span><b class="accent step"></b></div>
    <canvas class="demo" aria-label="Animated form for ${esc(e.name)}"></canvas><div class="cue"></div>
    <div class="controls"><button class="prev">Prev</button><button class="primary play">Play</button><button class="next">Next</button><button aria-label="Toggle half speed" class="speed">1×</button></div></div>`:''}
    <div><h3 class="accent">How to do it</h3><p>${esc(e.guide)}</p></div>
    <div><b class="accent">Main muscles</b><p>${esc(e.main)}</p></div>
    ${e.also?`<div><b class="accent">Also works</b><p>${esc(e.also)}</p></div>`:''}
    ${[e.easier,e.harder].map((k,i)=>catalog[k]?btn(back?'returnGuide':'guide',(i?'Progression':'Easier')+' · '+esc(catalog[k].name),'',k):'').join('')}
    ${pick?btn('pickMove',picker.index<0?'Add exercise':'Use replacement','primary',id):page==='Library'?btn('addDay','Add to workout day','primary',id):''}
    ${back?btn('backMode','Back to workout',''):''}`);
  if(e.steps)cleanup=animate($('.motion'),e);
}

let amount,level;
function focusSlot(n){
  const list=slots(db.active);
  current=n??Math.max(0,list.findIndex(x=>!x.done));
  const {logs,m}=list[current];
  amount=logs.at(-1)?.amount||m.min;level=effort(logs.at(-1)||{})||3;
}
function session(){
  const s=db.active,list=slots(s),{i,m,logs,target,done}=list[current],e=exercise(m.exerciseId),all=list.every(t=>t.done);
  const last=db.history.flatMap(h=>h.entries.filter(x=>h.routine.moves[x.moveIndex].exerciseId===e.id).slice(-1))[0];
  const count=list.reduce((n,t)=>n+t.m.sets-Math.max(0,t.target-t.logs.length),0),planned=list.reduce((n,t)=>n+t.m.sets,0);
  return `<div class="stack">
  <div class="spread"><div><div class="eyebrow">${esc(s.mode)} · ${count}/${planned} sets</div><h1>${esc(s.routine.name)}</h1></div>${btn('alert','Alert','')}</div>
  <progress max="${planned}" value="${count}"></progress>
  <div class="panel stack">
  <div class="spread"><div><h2>${esc(e.name)}</h2>${small(rx(m,target)+' · '+m.rest+'s rest')}</div>${!done?btn('swap','Swap','text',current):''}</div>
  ${btn('guide',thumb(e.id)+'<span>Form demo'+small(esc(e.main))+'</span>','left',e.id)}
  ${last?small('Last workout · '+summary(last,e.timed)):''}
  <label for="amount">${e.timed?'Seconds held':'Reps completed'} · Any positive amount</label>
  <div class="row counter">${btn('amount','−','',-1,'Decrease')}<input id="amount" class="fill" type="number" inputmode="numeric" min="1" max="3600" value="${amount}">${btn('amount','+','',1,'Increase')}</div>
  <b>How did the set feel?</b>
  <div class="stack tight"><div class="controls scale">${ratings.map((r,j)=>btn('level',j+1,level===j+1?'on':'',j+1,(j+1)+' '+r.label)).join('')}</div>
  <div class="spread small"><span>Very easy</span><span>Very hard</span></div>
  <div id="effort" aria-live="polite"></div></div>
  ${btn('log',done?'Log extra set':'Log set','primary')}
  ${done?btn(all?'finish':'nextMove',all?'Finish workout':'Next exercise'):''}
  ${logs.map((x,j)=>`<div class="spread small"><span>Set ${j+1}</span>${summary(x,e.timed)}</div>`).join('')}
  </div>
  <div class="controls">${btn('notes','Workout notes')}${s.entries.length?btn('undo','Undo last set'):''}</div>
  <h2>Exercises</h2>${list.map((t,j)=>moveRow(t.m.exerciseId,`${t.logs.length}/${t.target} sets${j===current?' · Current':''}${t.done?' · Done':''}`,'slot',j)).join('')}
  ${btn('finish','Finish workout','primary')}${btn('discard','Discard workout','text danger')}</div>`;
}
function refreshLevel(){
  const r=ratings[level-1],e=exercise(slots(db.active)[current].m.exerciseId);
  $('#effort').textContent=r.label+' · '+(e.timed?r.hold:r.reps);
  document.querySelectorAll('.scale button').forEach(b=>{b.classList.toggle('on',+b.dataset.v===level);b.setAttribute('aria-pressed',+b.dataset.v===level)});
}
function log(){
  amount=Number($('#amount').value);
  if(!Number.isInteger(amount)||amount<1||amount>3600)return toast('Enter a whole number from 1 to 3600.');
  const s=db.active,{i,m}=slots(s)[current];
  s.entries.push({moveIndex:i,amount,load:0,effort:ratings[level-1].key,rir:-1});save();
  if(prefs.auto&&m.rest&&slots(s).some(t=>!t.done))rest(m.rest);
  else rest(0);
  render(true);
}
function edit(i,id){
  draft=i<0?{id:uid(),name:'',description:'',mode:'',moves:[]}:clone(db.routines[i]);
  if(id)draft.moves.push({...exercise(id).move});
  page='Edit';render();
}
function editor(){
  return `<div class="stack"><div class="spread"><h1>Edit day</h1>${btn('saveDay','Save day','primary')}</div>
    <div class="panel stack"><label>Day name<input maxlength="250" data-day="name" value="${esc(draft.name)}"></label>
    <label>Description<textarea maxlength="2000" data-day="description">${esc(draft.description)}</textarea></label></div>
    <div class="spread"><h2>Exercises</h2>${btn('swap',icon('plus')+'Add','text',-1)}</div>
    ${draft.moves.map((m,i)=>{
      const e=exercise(m.exerciseId);
      return `<div class="panel stack">
      ${btn('guide',thumb(e.id)+`<span>${esc(e.name)}${small(esc(e.main))}<span class="accent small">Preview form</span></span>`,'plain left',e.id)}
      <div class="fieldGrid">${['sets','min','max','rest'].map((k,j)=>`<label>${['Sets','Min '+unit(m),'Max '+unit(m),'Rest (s)'][j]}<input type="number" inputmode="numeric" value="${m[k]}" data-m="${i}" data-field="${k}"></label>`).join('')}</div>
      <div class="controls">${i?btn('up','Up','',i):''}${i<draft.moves.length-1?btn('down','Down','',i):''}${btn('swap','Swap','',i)}${btn('remove','Remove','danger',i)}</div></div>`;
    }).join('')}
    ${btn('swap','Add exercise','',-1)}${btn('saveDay','Save day','primary')}
    ${btn('cancelEdit','Cancel','text')}${db.routines.some(r=>r.id===draft.id)?btn('deleteDay','Delete day','text danger'):''}</div>`;
}
function saveDay(){
  draft.name=draft.name.trim();
  if(!draft.name||!draft.moves.length||draft.moves.length>200)return toast('Enter a name and add 1–200 exercises.');
  if(draft.moves.some(m=>![m.min,m.max,m.rest,m.sets].every(Number.isInteger)||m.min<1||m.max<m.min||m.max>3600||m.sets<1||m.sets>100||m.rest<0||m.rest>3600))return toast('Check the set counts (1–100), minimum, maximum and rest (0–3600).');
  const i=db.routines.findIndex(r=>r.id===draft.id);
  if(i<0)db.routines.push(draft);else db.routines[i]=draft;
  save();draft=null;go('Train');
}
function library(){
  return `<div class="stack"><div class="spread"><h1>${picker?picker.index<0?'Add exercise':'Swap exercise':'Library'}</h1>${picker?btn('cancelPick','Cancel','text'):btn('custom',icon('plus')+'Custom','text')}</div>
    <input id="search" type="search" placeholder="Search moves or muscles" aria-label="Search exercises">
    <div class="strip">${['All','Push','Pull','Legs','Core','Conditioning','Mobility'].map(k=>btn('filter',k,k===libraryFilter?'on':'',k)).join('')}</div>
    ${picker?btn('custom','Create custom exercise'):''}<div class="results"></div></div>`;
}
function listMoves(){
  const ids=new Set(Object.keys(catalog).filter(k=>catalog[k].canonical===k));
  for(const r of [...db.routines,draft,db.active?.routine])for(const m of r?.moves||[])if(!Object.hasOwn(catalog,m.exerciseId))ids.add(m.exerciseId);
  const prior=picker?.id?exercise(picker.id):null;
  const rank=e=>!prior?0:[prior.easier,prior.harder].includes(e.id)?0:e.focus===prior.focus?1:e.group===prior.group?2:3;
  const words=$('#search').value.toLowerCase().split(/[\s-]+/);
  const list=[...ids].map(exercise).filter(e=>e.id!==prior?.id&&(libraryFilter==='All'||(e.group||'Mobility')===libraryFilter)&&words.every(w=>[e.name,e.main,e.also,e.focus,e.group].join(' ').toLowerCase().includes(w))).sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name));
  $('.results').innerHTML=list.map(e=>moveRow(e.id,(prior&&rank(e)===0?(prior.easier===e.id?'Easier':'Progression')+' · ':'')+e.main,'guide',e.id,picker?ib('pickMove','plus','Choose '+e.name,e.id):'')).join('')||'<p>No matching moves.</p>';
  paintThumbs();
}
function leavePicker(){
  page=picker.from;picker=null;libraryFilter='All';render();
}
function pickMove(id){
  if(!picker){addDay(id);return}
  const i=picker.index;
  if(picker.from==='Session'){
    if(!swap(db.active,i,id))return alert('Choose a different exercise with sets left.');
    save();focusSlot(i);
  }else if(i<0)draft.moves.push({...exercise(id).move});
  else draft.moves[i]={...exercise(id).move,sets:draft.moves[i].sets};
  leavePicker();
}
function addDay(id){
  modal('Add to workout day',db.routines.map((r,i)=>btn('addTo',esc(r.name),'',i)).join('')+btn('addTo','New day','primary',-1));
  dialog.dataset.move=id;
}
function coaching(){
  suggestions=coach(db);
  return `<div class="stack"><h1>Training coach</h1>
  <div class="panel stack"><h2>Working sets at home</h2><p>Warm up with a few easy reps. Start at the low end of the range and leave 2–3 clean reps in reserve. For holds, stop while you can still keep your position.</p><p class="muted">Keep tempo and hand resistance consistent.</p></div>
  ${suggestions.map(({r,index,next,reason},i)=>`<div class="panel stack"><div class="eyebrow">${esc(r.name)}</div><h3>${esc(exercise(r.moves[index].exerciseId).name)}</h3><p>${reason}</p>
  ${moveRow(next.exerciseId,rx(next)+' · '+next.rest+'s rest')}
  ${btn('apply','Apply to future workouts','primary',i)}</div>`).join('')||'<div class="panel stack"><h2>Keep your current targets</h2><p>Complete two comparable Full workouts and rate each set to get suggestions for your next session.</p></div>'}
  <div class="panel"><h2>Effort scale</h2>${ratings.map((r,i)=>`<div class="infoLine"><b class="accent">${i+1}</b><div>${r.label}${small(r.reps)}</div></div>`).join('')}</div></div>`;
}
function historyPage(){
  return `<div class="stack"><div class="spread"><h1>History</h1>${btn('settings','Backups','text')}</div>
  ${db.history.map((s,i)=>btn('detail',`<span>${esc(s.routine.name)}${small(fmt(s.finished)+' · '+esc(s.mode))}</span><span class="small">${s.entries.length} sets</span>`,'spread panel',i)).join('')||'<div class="panel stack"><h2>No workouts yet</h2><p>Finish your first session or import an IronLog backup in Settings.</p></div>'}</div>`;
}
function detail(s){
  modal(s.routine.name,`<div class="muted">${fmt(s.finished)} · ${Math.round((s.finished-s.started)/60000)} min · ${s.entries.length} sets</div>
  ${s.notes?`<p class="note">${esc(s.notes)}</p>`:''}
  ${s.routine.moves.map((m,i)=>{
    const logs=s.entries.filter(x=>x.moveIndex===i),e=exercise(m.exerciseId);
    return logs.length?`<div><h3>${esc(m.recordedName||e.name)}</h3>${logs.map((x,j)=>`<div class="infoLine small">${j+1}. ${summary(x,m.recordedTimed??e.timed)}</div>`).join('')}</div>`:'';
  }).join('')}`);
}

function unlock(){
  if(!window.AudioContext)return;
  if(!ctx){
    ctx=new AudioContext();gain=ctx.createGain();gain.connect(ctx.destination);
    alertAudio.then(bytes=>bytes&&ctx.decodeAudioData(bytes)).then(b=>buffer=b).catch(()=>{});
  }
  ctx.resume().catch(()=>{});
}
function silence(){
  if(tone){try{tone.stop()}catch{}tone=null}
  navigator.vibrate?.(0);
}
function ring(){
  silence();
  if(prefs.vibration)navigator.vibrate?.([350,180,350]);
  if(!ctx||!prefs.volume)return;
  gain.gain.value=prefs.volume/100;
  if(buffer){tone=ctx.createBufferSource();tone.buffer=buffer}
  else {tone=ctx.createOscillator();tone.frequency.value=740}
  tone.connect(gain);tone.start();if(!buffer)tone.stop(ctx.currentTime+.55);
}
function rest(n){
  silence();alarmDone=false;deadline=n?Date.now()+n*1000:0;
  localStorage.setItem(key+'-rest',deadline);updateClock();syncWake();
}
function updateClock(){
  const clock=$('#clock');clock.hidden=!deadline;
  if(!deadline){clock.innerHTML='';return}
  const n=Math.max(0,Math.ceil((deadline-Date.now())/1000));
  if(!n&&!alarmDone){alarmDone=true;if(Date.now()-deadline<60000)ring()}
  if(!$('#remaining')||(!n)!==!!$('#restDone')){
    clock.innerHTML=`<div class="row"><strong class="fill accent" id="remaining"></strong>${n?btn('extend','+15s'):'<span id="restDone"></span>'}${btn('alert','Alert')}${btn('stop',n?'Stop':'Dismiss')}</div>`;
  }
  $('#remaining').textContent=n?'Rest '+seconds(n):'Rest complete';
}
async function syncWake(){
  try{
    if(!(db.active||deadline)||!prefs.awake){await wakeLock?.release();wakeLock=null;return}
    if(document.visibilityState==='visible'&&navigator.wakeLock&&(!wakeLock||wakeLock.released))wakeLock=await navigator.wakeLock.request('screen');
  }catch{}
}
document.addEventListener('visibilitychange',()=>{updateClock();syncWake()});
setInterval(updateClock,350);
function settings(full){
  const toggle=(k,label,disabled=false)=>`<label class="spread">${label}<input type="checkbox" data-pref="${k}" ${prefs[k]&&!disabled?'checked':''} ${disabled?'disabled':''}></label>`;
  modal(full?'Settings':'Rest alert',`<div><label class="spread" for="volume">Alarm volume <b id="percent" class="accent">${prefs.volume}%</b></label><input id="volume" type="range" min="0" max="100" value="${prefs.volume}"></div>
  ${toggle('vibration',navigator.vibrate?'Vibrate after rest':'Vibration unavailable in this browser',!navigator.vibrate)}
  <div class="controls">${btn('test','Test alert')}${btn('quiet','Stop sound')}</div>
  ${toggle('auto','Start rest after logging a set')}
  ${navigator.wakeLock?toggle('awake','Keep screen awake during workouts'):''}
  <p class="small">Keep the app open and your screen on for reliable alerts. Your device volume sets the maximum.</p>
  ${full?`${btn('timer','Start a rest timer')}
  <h3>Workout backups</h3><p class="small">Your workouts stay on this device. Export a copy before clearing website data or changing phones. Importing merges history and adds missing days.</p>
  <div class="controls">${btn('import','Import backup')}${btn('export','Export backup','primary')}</div>
  <h3>Install on iPhone</h3><p class="small">In Safari, tap Share, then Add to Home Screen. Enable Open as Web App if shown. Open the new icon before importing your backup.</p>
  <p class="small">IronLog Home · 1.6 · <span id="offline">${offline}</span></p>`:''}`);
  cleanup=silence;
}
function exportData(){
  const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));
  link.download='IronLog-Home-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
$('#file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;e.target.value='';
  try{
    imported=merge(db,JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
    modal('Import backup',`<p>${imported.added} new workouts and ${imported.days} new or updated days. Existing edits and duplicate workouts are skipped.</p>
    ${imported.out.active?.id!==db.active?.id?'<p>The backup will also update your active workout.</p>':''}${btn('merge','Import','primary')}`);
  }catch{modal('Import failed','<p>Choose an IronLog Android or web history JSON backup. Your current workouts are unchanged.</p>')}
};
document.addEventListener('input',({target:t})=>{
  if(t.id==='amount')amount=t.value.replace(/\D/g,'');
  if(t.id==='search')listMoves();
  if(t.dataset.day)draft[t.dataset.day]=t.value;
  if(t.dataset.field)draft.moves[t.dataset.m][t.dataset.field]=t.value===''?null:Number(t.value);
  if(t.id==='volume'||t.dataset.pref){
    if(t.id==='volume'){
      prefs.volume=Number(t.value);$('#percent').textContent=t.value+'%';if(gain)gain.gain.value=prefs.volume/100;
    }else{prefs[t.dataset.pref]=t.checked;if(!prefs.vibration)navigator.vibrate?.(0);syncWake()}
    localStorage.setItem(key+'-prefs',JSON.stringify(prefs));
  }
});

document.addEventListener('click',ev=>{
  const b=ev.target.closest('button[data-a]');if(!b)return;
  const {a,v}=b.dataset,i=Number(v),s=db.active;
  if(['test','begin','log','resume','startTimer','extend'].includes(a))unlock();
  switch(a){
    case 'nav':go(v);break;
    case 'close':close();break;
    case 'date':chosenDate=i;render(true);break;
    case 'nextday':chosenDate=null;render(true);break;
    case 'choose':choose(i);break;
    case 'mode':choose(modeIndex,v);break;
    case 'backMode':choose(modeIndex,mode);break;
    case 'returnGuide':guide(v,true);break;
    case 'guide':guide(v,dialog.open&&!!dialog.querySelector('[data-a="begin"],[data-a="backMode"]'));break;
    case 'begin':
      if(s)return;
      db.active=start(db.routines[modeIndex],mode);save();rest(0);focusSlot();go('Train');break;
    case 'resume':focusSlot();go('Train');break;
    case 'level':level=i;refreshLevel();break;
    case 'amount':amount=Math.min(3600,Math.max(1,(parseInt(amount)||0)+i));$('#amount').value=amount;break;
    case 'slot':focusSlot(i);render();break;
    case 'nextMove':focusSlot();render();break;
    case 'log':log();break;
    case 'notes':modal('Workout notes',`<textarea id="notes" maxlength="20000">${esc(s.notes)}</textarea>${btn('saveNotes','Save notes','primary')}`);break;
    case 'saveNotes':s.notes=$('#notes').value;save();close();break;
    case 'undo':{
      let n=s.entries.pop().moveIndex;
      while(s.swapSources?.includes(n))n=s.routine.moves.length-s.swapSources.length+s.swapSources.indexOf(n);
      save();rest(0);focusSlot(slots(s).findIndex(t=>t.i===n));render();break;
    }
    case 'finish':
      if(!s.entries.length)return toast('Log at least one set first.');
      if(!confirm('Finish and save '+s.entries.length+' sets?'))return;
      s.finished=Date.now();db.history.unshift(s);db.active=null;save();rest(0);go('Train');toast('Workout saved to History.');break;
    case 'discard':
      if(confirm('Discard this active workout and its sets?')){db.active=null;save();rest(0);go('Train')}break;
    case 'edit':edit(i);break;
    case 'saveDay':saveDay();break;
    case 'cancelEdit':go('Train');break;
    case 'deleteDay':
      if(confirm('Delete this day from the plan? Your history will stay.')){db.routines=db.routines.filter(r=>r.id!==draft.id);save();draft=null;go('Train')}break;
    case 'up':case 'down':draft.moves.splice(i+(a==='up'?-1:1),0,draft.moves.splice(i,1)[0]);render(true);break;
    case 'remove':draft.moves.splice(i,1);render(true);break;
    case 'swap':
      picker={from:page,index:i,id:page==='Session'?slots(s)[i].m.exerciseId:draft.moves[i]?.exerciseId};page='Pick';libraryFilter='All';render();break;
    case 'pickMove':pickMove(v);break;
    case 'cancelPick':leavePicker();break;
    case 'addDay':addDay(v);break;
    case 'addTo':edit(i,dialog.dataset.move);break;
    case 'custom':modal('Custom exercise',`<label>Name<input id="custom" maxlength="80"></label><label class="spread">Measure in seconds<input id="timed" type="checkbox"></label>${btn('create','Continue','primary')}`);break;
    case 'create':if($('#custom').value.trim())pickMove('custom-'+($('#timed').checked?'time:':'reps:')+$('#custom').value.trim());else $('#custom').focus();break;
    case 'filter':libraryFilter=v;document.querySelectorAll('.strip button').forEach(t=>t.classList.toggle('on',t===b));listMoves();break;
    case 'detail':detail(db.history[i]);break;
    case 'apply':{
      const {r,index,next}=suggestions[i];
      if(confirm('Apply this change to '+r.name+' for future sessions?')){r.moves[index]=next;save();render(true);toast('Plan updated.')}break;
    }
    case 'timer':modal('Rest timer',`<label>Seconds<input id="duration" type="number" inputmode="numeric" min="1" max="3600" value="60"></label>${btn('startTimer','Start timer','primary')}${btn('alert','Alert settings')}`);break;
    case 'startTimer':{
      const n=Number($('#duration').value);if(!Number.isInteger(n)||n<1||n>3600)return alert('Choose 1–3600 seconds.');
      close();rest(n);break;
    }
    case 'extend':rest(Math.max(0,Math.ceil((deadline-Date.now())/1000))+15);break;
    case 'stop':rest(0);break;
    case 'alert':settings(false);break;
    case 'settings':settings(true);break;
    case 'test':ring();break;
    case 'quiet':silence();break;
    case 'import':$('#file').click();break;
    case 'merge':{
      if(draft&&!confirm('Leave the unsaved day and import this backup?'))return;
      const changed=db.active?.id!==imported.out.active?.id;db=imported.out;save();if(changed)rest(0);
      if(db.active)focusSlot();draft=picker=null;go('Train');toast('Backup imported.');break;
    }
    case 'export':exportData();break;
  }
});
let offline='Online only';
function status(t){offline=t;if($('#offline'))$('#offline').textContent=t}
if('serviceWorker' in navigator){
  status('Preparing offline access');
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>status('Offline files ready')).catch(()=>status('Online only'));
}
if(db.active){page='Session';focusSlot()}
render();

