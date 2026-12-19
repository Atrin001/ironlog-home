import {catalog, names, presets, ratings} from './catalog.js';
export const clone = x => JSON.parse(JSON.stringify(x));
export const fresh = () => ({format:'ironlog-android',version:1,program:'home',routines:clone(presets),history:[],active:null});
export const modes = ['Full','Fewer reps','Short','Recovery'];
export const uid = () => crypto.randomUUID();
export function exercise(id) {
  if(Object.hasOwn(catalog,id)) return catalog[id];
  const known=Object.hasOwn(names,id)?names[id]:null;
  const timed=known?known[1]:id.startsWith('custom-time:');
  return {id,name:known?.[0]||id.replace(/^custom-(reps|time):/,''),timed,group:'Custom',main:'Unspecified',
    guide:'Use a steady pace and stop the set if you lose control of the movement.',
    move:{exerciseId:id,sets:3,min:timed?20:6,max:timed?30:10,rest:60}};
}
export function variant(base,mode) {
  const r=clone(base);r.mode=mode;
  if(mode==='Short') r.moves=r.moves.slice(0,5);
  for(const m of r.moves) {
    if(mode==='Fewer reps') for(const k of ['min','max']) m[k]=Math.max(1,Math.round(m[k]*2/3));
    if(['Short','Recovery'].includes(mode)) m.sets=Math.min(2,m.sets);
  }
  return r;
}
export function start(r,mode) {
  return {id:uid(),started:Date.now(),finished:0,mode,routine:variant(r,mode),notes:'',entries:[],swapSources:[]};
}
export function slots(s) {
  const swaps=s.swapSources||[], base=s.routine.moves.length-swaps.length;
  return Array.from({length:base},(_,i)=>{
    let remaining=s.routine.moves[i].sets;
    while(swaps.includes(i)){
      remaining-=s.entries.filter(e=>e.moveIndex===i).length;i=base+swaps.indexOf(i);
    }
    const logs=s.entries.filter(e=>e.moveIndex===i);
    return {i,m:s.routine.moves[i],logs,target:Math.max(0,remaining),done:logs.length>=remaining};
  });
}
export function swap(s,slot,id) {
  const {m,i,done}=slots(s)[slot];
  if(s.routine.moves.length>=200||done||m.exerciseId===id)return false;
  (s.swapSources??=[]).push(i);
  s.routine.moves.push({...exercise(id).move,sets:m.sets});
  return true;
}
export const total=r=>r.moves.reduce((n,m)=>n+m.sets,0);
export const effort=e=>ratings.findIndex(r=>r.key===e.effort)+1;
export function coach(db) {
  const results=[];
  for(const r of db.routines) r.moves.forEach((m,index)=>{
    const id=m.exerciseId, ex=exercise(id), nth=r.moves.slice(0,index).filter(a=>a.exerciseId===id).length;
    const pair=[];
    for(const s of db.history) {
      if(s.routine.id!==r.id||Date.now()-s.finished>56*86400000||s.finished-s.started>8*3600000||/short|recovery|fewer reps/i.test(s.mode))continue;
      const swaps=s.swapSources||[];
      const i=s.routine.moves.map((a,i)=>i).slice(0,s.routine.moves.length-swaps.length).filter(i=>s.routine.moves[i].exerciseId===id)[nth];
      if(i==null||swaps.includes(i))continue;
      const prior=s.routine.moves[i];
      if(prior.recordedTimed!=null&&prior.recordedTimed!==ex.timed)continue;
      const logs=s.entries.filter(e=>e.moveIndex===i).slice(0,m.sets);
      if(logs.length<m.sets||['min','max','rest','sets'].some(k=>m[k]!==prior[k])||logs.some(e=>e.load))break;
      pair.push({low:Math.min(...logs.map(e=>e.amount)),peak:Math.max(...logs.map(effort)),rated:logs.every(effort)});
      if(pair.length===2)break;
    }
    if(pair.length!==2)return;
    const next={...m}, step=ex.timed?5:1,limit=ex.timed?120:30;
    let reason;
    if(pair.every(p=>p.low<m.min)) {
      reason='You fell short of your minimum in both workouts.';
      if(catalog[ex.easier])Object.assign(next,catalog[ex.easier].move,{sets:m.sets});
      else if(m.min>1){next.min=Math.max(1,m.min-step);next.max=Math.max(next.min,m.max-step);}
      else if(m.sets>1)next.sets--;else return;
    } else if(pair.every(p=>p.peak>=4)&&m.rest<180){
      reason='You rated a set Hard or higher in both workouts. Try a longer rest.';
      next.rest=Math.min(180,m.rest+(pair.every(p=>p.peak===5)?30:15));
    } else if(pair.every(p=>p.low>=m.max&&p.rated&&p.peak<=3)){
      reason='You hit the top of your range at Steady or easier in both workouts.';
      if(catalog[ex.harder])Object.assign(next,catalog[ex.harder].move,{sets:m.sets});
      else if(m.max<limit){next.min+=step;next.max=Math.min(limit,m.max+step);}else return;
    } else return;
    results.push({r,index,next,reason});
  });
  return results;
}

function check(ok){if(!ok)throw Error('Invalid IronLog backup. Your current workouts are unchanged.')}
const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const label=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
function validateDay(r) {
  check(label(r.id,500)&&label(r.name,250)&&typeof (r.description??'')==='string'&&(r.description||'').length<=2000&&Array.isArray(r.moves)&&r.moves.length<=200);
  for(const m of r.moves)check(label(m.exerciseId,500)&&int(m.sets,1,100)&&int(m.min,1,3600)&&int(m.max,m.min,3600)&&int(m.rest,0,3600));
}
function validateSession(s,active) {
  validateDay(s.routine);
  check(label(s.id,500)&&int(s.started,1,8640000000000000)&&(active?!s.finished&&s.routine.moves.length:int(s.finished,s.started,8640000000000000)));
  check(typeof (s.notes??'')==='string'&&(s.notes||'').length<=20000&&typeof (s.mode??'')==='string'&&Array.isArray(s.entries));
  const swaps=s.swapSources||[],moves=s.routine.moves,base=moves.length-swaps.length;
  check(Array.isArray(swaps)&&new Set(swaps).size===swaps.length);
  swaps.forEach((n,j)=>check(int(n,0,base+j-1)&&moves[n].sets===moves[base+j].sets));
  for(const e of s.entries)check(int(e.moveIndex,0,moves.length-1)&&int(e.amount,0,3600)&&Number.isFinite(e.load)&&e.load>=0&&e.load<=10000&&(!e.effort||effort(e)>0)&&
    (e.rir==null||Number.isFinite(e.rir)&&e.rir>=-1&&e.rir<=100));
}
function legacy(w) {
  const finished=typeof w.date==='number'?w.date*(w.date<1e10?1000:1):Date.parse(w.date+(w.date.length===10?'T12:00:00+03:30':''));
  const started=finished-1000*(w.durationSeconds??((w.duration||0)*60));
  const entries=[], moves=w.exercises.map((v,moveIndex)=>{
    const [name,convention,timed,sets]=Array.isArray(v)?v:[v.name,v.convention,v.isTimed,v.sets];
    for(const [load,amount,rir] of sets)entries.push({moveIndex,load:load||0,amount,rir:rir??-1,effort:rir==null||rir<0||rir>10?'':rir<2?'hard':rir<4?'steady':'easy'});
    const id=Object.keys(names).find(k=>names[k][0]===name)||'custom-'+(timed?'time:':'reps:')+name;
    return {...exercise(id).move,recordedName:name,recordedTimed:!!timed,loadConvention:convention||''};
  });
  const id='web-'+(w.id||[finished,w.title,entries.length].join('-'));
  return {id,started,finished,entries,mode:w.mode||'',notes:w.notes||'',reportedSets:w.setCount??-1,routine:{name:w.title,id,moves,description:''}};
}
const homeDay=r=>r.moves.every(m=>!m.targetLoad&&(Object.hasOwn(catalog,m.exerciseId)||/^custom-(reps|time):./.test(m.exerciseId)));
const sameDay=(r,d)=>r.name===d.name&&r.description===d.description&&r.moves.length===d.moves.length&&r.moves.every((m,i)=>['exerciseId','min','max','rest','sets'].every(k=>m[k]===d.moves[i][k]));
const fingerprint=s=>JSON.stringify([s.finished,s.routine.name,s.entries.map(e=>[e.amount,e.load])]);
export function merge(db,data){
  if(data.format==='ironlog-web-history') data={...fresh(),routines:[],history:data.history.map(legacy)};
  check(data.format==='ironlog-android'&&data.version===1&&Array.isArray(data.routines)&&Array.isArray(data.history));
  const out=clone(db), ids=new Set(out.history.map(s=>s.id)), legacyKeys=new Set(out.history.filter(s=>s.id.startsWith('web-')).map(fingerprint));
  let days=0;
  for(const s of data.history){
    validateSession(s,false);
    if(ids.has(s.id)||s.id.startsWith('web-')&&legacyKeys.has(fingerprint(s)))continue;
    ids.add(s.id);out.history.push(s);
  }
  if(out.active&&ids.has(out.active.id))out.active=null;
  out.history.sort((a,b)=>b.finished-a.finished);
  if(data.program==='home'){
    for(const r of data.routines){
      validateDay(r);if(!homeDay(r)||!r.moves.length)continue;
      const i=out.routines.findIndex(a=>a.id===r.id), original=presets.find(a=>a.id===r.id);
      if(i<0){out.routines.push(r);days++;}
      else if(original&&sameDay(out.routines[i],original)&&!sameDay(r,original)){out.routines[i]=r;days++;}
    }
    if(data.active&&!out.active&&!ids.has(data.active.id)){
      validateSession(data.active,true);
      if(homeDay(data.active.routine)&&!data.active.entries.some(e=>e.load))out.active=data.active;
    }
  }
  return {out,days,added:out.history.length-db.history.length};
}
