import {dailyMix} from './mix.js?v=873e4b89bd79';
export const locked={contentVersion:'78b41df00a95955aa10c',practiceVersion:'dfb24e1e73f0dc2ad48e',frequencyVersion:'cf1-3b011893fe1b5912',policyVersion:'cf1-candidate.1-4ab1494f6cf9'};
export function checkVersions(v){
 for(const k of Object.keys(locked)) if(!v||v[k]!==locked[k]) throw new Error('版本不匹配 '+k);
}
export function getImportance(model,k,v){
 const p=model.points[k];
 if(!p||!model.terms.includes(v))throw new Error('未知考点或册次');
 return {grade:p.grade[v],evidence:p.st[v],papers:p.n[v],textbook:p.books};
}
export function isFocus(g){return g==='S'||g==='A'}
export function seedStream(seed){let x=seed>>>0;return ()=>((x=Math.imul(1664525,x)+1013904223>>>0)/4294967296)}
export function stableRandom(s){
 let h=2166136261;
 for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
 return (h>>>0)/4294967296;
}
export const asSet=a=>[...new Set(a)];
export function buildIndex(model){
 checkVersions(model.versions);
 const index=new Map(),denied=new Set(model.excluded.map(q=>q.id));
 for(const q of model.questions){
  if(!q.id||index.has(q.id)||denied.has(q.id)||!q.type||!q.options.length||!q.keys.length||q.keys.some(k=>!model.points[k]?.books.length))throw new Error('题目适配错误');
  q.lines=asSet(q.parts.map(p=>p.ctx));q.works=asSet(q.parts.map(p=>p.work));
  q.independent=q.mode==='single'&&q.keys.length===1;
  index.set(q.id,q);
 }
 model.index=index;model.denied=denied;return model;
}

// Pure selection routines verbatim from 92480cb7862507b6b354a397fec67da4e860b1bc
export function shuffle(values, random = Math.random) {
  const a = values.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}



export function normalizeSettings(model,input){
 checkVersions(input.versions||model.versions);
 let {volume,scope='cumulative',target=10,seed=1,day=0,profile='fresh',learnedWorks}=input;
 const i=model.terms.indexOf(volume);
 if(i<0||!['current_volume','cumulative'].includes(scope)||![5,10,15].includes(target)||!Number.isSafeInteger(day)||!Number.isSafeInteger(seed))throw Error('学习设置无效');
 if(volume==='九下')scope='cumulative';
 const books=model.terms.slice(scope==='current_volume'?i:0,i+1);
 return {volume,scope,target,seed,day,profile,books,learnedWorks};
}
export function rejectReason(model,q,ctx){
 if(!q||model.denied.has(q.id)||model.index.get(q.id)!==q)return '不在 CF-1 适配清单';
 if(!q.allowed.includes(ctx.volume)||q.books.some(t=>!ctx.books.includes(t)))return '题干或对照语境超出已学册次';
 if(ctx.scope==='current_volume'&&(!q.current.includes(ctx.volume)||q.reviewOnly))return '仅适用于累计复习';
 if(ctx.learnedWorks&&q.works.some(w=>!ctx.learnedWorks.includes(w)))return '超出已学篇目';
 if(q.keys.some(k=>!model.points[k].grade[ctx.volume]||!model.points[k].books.some(t=>ctx.books.includes(t))))return '教学考点未准入';
 return null;
}



export function candidatePool(model,input){
 const ctx=normalizeSettings(model,input),v=ctx.volume;
 const pool=model.questions.filter(q=>!rejectReason(model,q,ctx));
 const keys=asSet(pool.flatMap(q=>q.keys));
 const all=Object.keys(model.points).filter(k=>model.points[k].grade[v]&&model.points[k].books.some(b=>ctx.books.includes(b)));
 const high=new Set(all.filter(k=>isFocus(model.points[k].grade[v])));
 const highKeys=keys.filter(k=>high.has(k)),baseKeys=keys.filter(k=>!high.has(k));
 const singles=new Map(keys.map(k=>[k,[]]));
 const shared={};
 for(const k of keys){
  const t=model.points[k];
  shared[k]=t.word==='但'&&['实词','虚词'].includes(t.kind)?'但/限止':k;
 }
 for(const q of pool)if(q.independent)singles.get(q.keys[0]).push(q);
 return {ctx,pool,keys,high,highKeys,baseKeys,all,singles,shared};
}

export function reviewWindow(state,rules){
 if(state==='稳定掌握')return rules.stableDays;
 if(state==='初步掌握')return rules.basicDays;
 if(state==='初次正确')return rules.firstDays;
 return 1;
}
export function reviewState(state,last,today,rules){
 const dueAt=last+reviewWindow(state,rules);
 const weak=['反复错误','首次错误','提示后正确'].includes(state);
 return {state:today>=dueAt&&!weak?'待复习':state,base:state,weak,dueAt,due:today>=dueAt,stable:state==='稳定掌握'&&today<dueAt};
}


export function evidenceState(attempts,day,rules){
 if(!attempts.length)return {state:'未学习',weak:false,stable:false,due:false,contexts:0,independent:0};
 const a=attempts.slice().sort((x,y)=>x.day-y.day),last=a.at(-1);
 let errors=0,streak=[],recent=a.slice(-5);
 for(const x of recent)if(!x.correct||x.hint)errors++;
 for(const x of a){if(x.correct&&!x.hint)streak.push(x);else streak=[];}
 const contexts=new Set(streak.map(x=>x.context)).size;
 const dates=[...new Set(streak.map(x=>x.day))];
 const delayed=dates.some((t,i)=>i>0&&t-dates[i-1]>=rules.delay);
 let state;
 if(last.hint&&last.correct)state='提示后正确';
 else if(!last.correct)state=errors>=2?'反复错误':'首次错误';
 else if(streak.length>=rules.min&&contexts>=rules.distinct&&delayed)state='稳定掌握';
 else if(contexts>=2)state='初步掌握';
 else state='初次正确';
 return {...reviewState(state,last.day,day,rules),independent:a.length,contexts,delayed,last:last.day,errors};
}
// 一次作答按 attemptId 幂等。比较和辨析只记综合表现，不传播到各义项。
export function historyState(model,events,day,rules){
 const attempts=new Map(),wrong=new Set(),progress=Object.create(null),seen=new Set(),lineLast=new Map(),lastQ=new Map(),lastK=new Map(),lineCounts=new Map(),kCounts=new Map();
 let integrated=0;
 for(const x of events.slice().sort((x,y)=>x.day-y.day)){
  if(!x.attemptId||seen.has(x.attemptId)||x.day>=day)continue;
  seen.add(x.attemptId);
  const q=model.index.get(x.id);if(!q)continue;
  progress[x.id]=true;
  if(x.correct&&!x.hint)wrong.delete(x.id);else wrong.add(x.id);
  lastQ.set(q.id,x.day);
  for(const l of q.lines){lineLast.set(l,x.day);lineCounts.set(l,(lineCounts.get(l)||0)+1)}
  for(const k of q.keys){lastK.set(k,x.day);kCounts.set(k,(kCounts.get(k)||0)+1)}
  if(!q.independent){integrated++;continue}
  const k=q.keys[0];if(!attempts.has(k))attempts.set(k,[]);
  attempts.get(k).push({...x,context:q.lines[0]});
 }
 const states=new Map(),weak=new Set(),due=new Set(),stable=new Set();
 for(const [k,ev] of attempts){
  const z=evidenceState(ev,day,rules);states.set(k,z);
  if(z.weak)weak.add(k);if(z.due)due.add(k);if(z.stable)stable.add(k);
 }
 return {attempts,states,weak,due,stable,wrong,progress,integrated,lastQ,lastK,kCounts,lineLast,lineCounts};
}

export function tracker(){return {ids:new Set(),lines:new Set(),works:new Set(),keys:new Set(),forms:new Set(),modes:{single:0,meaning:0,usage:0}}}
export function conflict(q,used){
 if(used.ids.has(q.id))return '已选同题';
 if(q.lines.some(t=>used.lines.has(t)))return '与已选题共用原句';
 return '';
}
export function reserve(q,used,info){
 used.ids.add(q.id);used.forms.add(q.form);used.modes[q.mode]++;
 for(const t of q.lines)used.lines.add(t);
 for(const w of q.works)used.works.add(w);
 for(const k of q.keys)used.keys.add(info.shared[k]);
}

// 先在同一层级换题，再看基础，最后按原选择器保留的合法题补位。
export function chain(lane){
 if(lane==='重点')return ['重点','基础','原池'];
 if(lane==='基础')return ['基础','原池'];
 return [lane,'同级','基础','原池'];
}
export function shortage(target,actual,poolLength){
 if(actual===target)return null;
 return {missing:target-actual,reason:poolLength<target?'范围内不同题号不足':'整句冲突，未凑满目标题量'};
}



export function pickInfo(q,lane,via,h,info,detail=''){
 const flags=[];
 if(q.keys.some(k=>info.high.has(k)))flags.push('重点');
 if(q.keys.some(k=>!info.high.has(k)))flags.push('基础');
 if(h.wrong.has(q.id))flags.push('原错题');
 if(q.independent){
  const k=q.keys[0];
  if(h.weak.has(k))flags.push('薄弱');
  else if(h.due.has(k))flags.push('到期');
  if(h.stable.has(k))flags.push('稳定未到期');
 }else flags.push('综合题不拆记掌握');
 return {id:q.id,keys:q.keys,mode:q.mode,lane,via,flags,detail};
}

export function taskObject(info,settings,strategy,picks,orders,shortage){
 const {volume,books,scope}=info.ctx,{day,seed,profile,target}=settings;
 const date=new Date(2026,11,14+day,12);
 const iso=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 const dist={single:0,usage:0,meaning:0};
 for(const p of picks)dist[p.mode]++;
 return {strategy,profile,day,seed,date:iso,volume:volume[0]+'年级'+volume[1]+'册',grade:volume[0]+'年级',term:volume,learningScope:scope,books,dailyTarget:target,
  target:picks.length,questionIds:picks.map(p=>p.id),distribution:dist,orders,completedIds:[],correctCount:0,createdAt:+date,startedAt:null,completedAt:null,status:picks.length?'ready':'empty',shortage,picks};
}
// 内存夹具。相同档案与日期返回原快照，不接触存储。
export function dayOnce(cache,profile,day,generate){
 const key=JSON.stringify([profile,day]);
 if(!cache.has(key))cache.set(key,structuredClone(generate()));
 return structuredClone(cache.get(key));
}

export function reviewQueue(info,h,today,mode='mix',paced=false){
 const list=[];
 for(const [k,z] of h.states){
  if(!z.due||!info.singles.get(k)?.length)continue;
  const a=h.attempts.get(k),last=a.at(-1);
  const weak=z.weak,errors=z.errors,high=info.high.has(k);
  const dates=new Set(a.map(x=>x.day)).size;
  // 掌握判据不变。复测只有熟句时采用低频抽检，不能把复现等同于迁移。
  const sparse=info.singles.get(k).length<3;
  const spread=parseInt(k.slice(-4),16)%7;
  const interval=weak?(dates<=2?2:dates<=4?4:7):
   z.base==='稳定掌握'?0:sparse?(dates===1?9+spread%3:dates===2?14+spread%5:25+spread):(dates===1?4:dates===2?7+spread%3:13+spread);
  const dueAt=paced?Math.max(z.dueAt,last.day+interval):z.dueAt;
  if(today<dueAt)continue;
  const wait=today-dueAt;
  const priority=wait>=7?0:weak?1:high?2:3;
  const rank=mode==='old'?[-wait,-errors]:mode==='weak'?[+!weak,-errors,-wait]:
   mode==='focus'?[+(wait<7),wait>=7?-wait:+!high,-wait,-errors]:
   [+(wait<7),wait>=7?-wait:-Math.floor(wait/3),+!weak,-errors,-wait,+!high];
  list.push({k,dueAt,rawDue:z.dueAt,wait,reviews:Math.max(0,dates-1),last:last.correct,again:!last.correct&&a.slice(0,-1).some(x=>!x.correct),weak,errors,high,priority,rank});
 }
 return list.sort((a,b)=>{for(let i=0;i<a.rank.length;i++){let d=a.rank[i]-b.rank[i];if(d)return d}return a.k<b.k?-1:a.k>b.k?1:0});
}








export const policy={version:'cf3-d2.2',mode:'mix',floor:'volume',protection:'other'};
export function quotaFor(v,n,day,weekly,plan,baseWeak){
 const unit=n/10;
 if(typeof plan==='number')return Math.round(unit*plan);
 if(plan.startsWith('week'))return Math.min(n-1,Math.max(0,Math.ceil(+plan.slice(4)*unit*(1+day%7)/7)-weekly));
 if(plan==='extra')return Math.round((baseWeak?4:2)*unit);
 return Math.round((v==='八上'?4:2)*unit);
}
export function chooseD2(model,info,h,config,opt={}){
 const settings={...info.ctx,...config}, {target:n,day,seed,volume:v}=settings;
 const mode=opt.mode||policy.mode,protection=opt.protection||policy.protection;
 const queue=opt.queue||reviewQueue(info,h,day,mode,true);
 const waiting=new Set(queue.map(z=>z.k));
 const baseWeak=[...h.weak].filter(k=>!info.high.has(k)).length>=4;
 const floor=quotaFor(v,n,day,opt.weekly||0,opt.floor??policy.floor,baseWeak);
 const used=tracker(),picks=[],rand=seedStream(seed+day*9973),high=[],base=[],delayed=[];
 const blocked=q=>conflict(q,used)||q.keys.some(k=>info.shared[k]==='但/限止'&&used.keys.has('但/限止'));
 const add=(q,lane,via,reason)=>{
  reserve(q,used,info);picks.push(pickInfo(q,lane,via,h,info,reason));
 };
 // 不拆综合题。稳定成员只允许陪同，必须有未稳定的直接目标。
 for(const q of info.pool){
  let stable=0,live=0,newK=0,focus=false,top=false,recent=false,uses=0,mixedWeak=false,queueOnly=false;
  for(const k of q.keys){
   if(h.stable.has(k)){stable++;continue}
   if(!h.states.has(k)||h.weak.has(k)||h.due.has(k))live++;
   if(h.weak.has(k))mixedWeak=true;
   if(q.independent&&waiting.has(k))queueOnly=true;
   if(info.high.has(k)){focus=true;if(model.points[k].grade[v]==='S')top=true}
   if(!h.kCounts.has(k))newK++;
   if(h.lastK.get(k)===day-1)recent=true;
   uses+=h.kCounts.get(k)||0;
  }
  let age=1e6,visits=0;
  for(const l of q.lines){age=Math.min(age,day-(h.lineLast.get(l)??-1e6));visits+=h.lineCounts.get(l)||0}
  const protect=stable&&(protection==='any'||stable===q.keys.length||protection==='other'&&!live);
  if(queueOnly||protect||age<=1||q.independent&&h.states.has(q.keys[0])&&!h.due.has(q.keys[0])){
   delayed.push({q,age,protect,queueOnly});continue;
  }
  const x={q,focus,newK,top,recent,visits,uses,seen:h.lastQ.has(q.id)||!!h.progress[q.id],wrong:h.wrong.has(q.id),mixed:!!stable,weak:mixedWeak,random:rand()};
  (focus?high:base).push(x);
 }
 const poolPressure=queue.length>=n*.5;
 // 当已跟踪考点足够多，保留复测位，优先以综合题轮换新内容，避免每天再增加过多单点债务。
 const tracked=Array.from(h.states.keys()).filter(k=>info.singles.get(k)?.length).length;
 const small=info.keys.length<=12*n;
 const throttle=!small&&(tracked>=n*9||tracked>=n*6&&poolPressure);
 const heavy=queue.length>n;
 const dueBudget=throttle?(heavy||tracked>=n*11&&((day-Math.min(day,...h.lastQ.values()))%3!==0)?0:1):n;
 const order=(a,b)=>Number(b.newK>0)-Number(a.newK>0)||Number(a.recent)-Number(b.recent)||
   b.newK-a.newK||a.uses-b.uses||Number(b.top)-Number(a.top)||Number(b.wrong)-Number(a.wrong)||Number(b.weak)-Number(a.weak)||Number(a.seen)-Number(b.seen)||Number(a.q.independent)-Number(b.q.independent)||a.visits-b.visits||a.random-b.random;
 base.sort(order);high.sort(order);
 function pick(list,lane,via='直取',relax=false){
  let best,level=99,count=0;
  for(const x of list){
   const q=x.q;
   if(blocked(q)||!relax&&!q.keys.some(k=>!used.keys.has(info.shared[k])&&!h.stable.has(k)&&(!x.focus||info.high.has(k))))continue;
   const sameWork=q.works.every(w=>used.works.has(w)),repeatForm=used.forms.has(q.form);
   const penalty=(x.newK===0?10:0)+(x.recent?5:0)+Number(sameWork)*2+Number(repeatForm)+Math.min(4,x.uses);
   if(!best||penalty<level){best=x;level=penalty}
   if(level===0||++count===6)break;
  }
  if(!best)return false;
  add(best.q,lane,via,[best.focus?'本期重点':'基础轮换',best.newK?'拓展未接触考点':'间隔换句',best.mixed?'稳定成员仅陪练':'',best.wrong?'旧错题复核':''].filter(Boolean).join(' · '));
  return true;
 }
 let done=0;
 // 积压时最多八成用于复测。复测的基础点也占基础位，始终留出至少两成给轮换。
 const urgent=queue.length>=n*.7;
 const cap=urgent?Math.floor(.8*n):Math.ceil(.65*n);
 const capacity=Math.min(cap,n-1);
 let baseReview=0;
 // Promised same-sense items spend ordinary review slots. Reserve their
 // original lines before filling the rest of the daily task.
 const reserved=new Set();
 for(const id of opt.revisit||[]){
  const q=info.pool.find(x=>x.id===id);
  if(!q?.independent||blocked(q)||done>=capacity||reserved.has(info.shared[q.keys[0]]))continue;
  const key=q.keys[0];
  add(q,h.weak.has(key)?'薄弱':'到期','直取','次日换句复习');
  reserved.add(info.shared[key]);
  done++;if(!info.high.has(key))baseReview++;
 }
 for(const z of queue){
  if(done>=capacity)break;
  if(reserved.has(info.shared[z.k]))continue;
  if(z.high&&n-done<=floor-baseReview)continue;
  const options=info.singles.get(z.k);
  let best,age=-1,frequency=Infinity;
  for(const q of options){
   if(blocked(q))continue;
   const gap=day-(h.lineLast.get(q.lines[0])??-1e6);
   if(gap<=1)continue;
   const count=h.lineCounts.get(q.lines[0])||0;
   if(count<frequency||count===frequency&&gap>age){best=q;age=gap;frequency=count}
  }
  if(!best)continue;
  add(best,z.weak?'薄弱':'到期','直取',(z.weak?'薄弱复测':'到期复习')+' · 等待 '+z.wait+' 天 · '+(frequency?'间隔再练':'换句检测'));
  done++;if(!z.high)baseReview++;
 }
 if(throttle){
  let allowed=dueBudget;
  for(const list of [high,base]){
   for(let j=0;j<list.length;j++){
    const x=list[j];
    if(!x.q.independent||!x.newK)continue;
    if(allowed>0){allowed--;continue}
    delayed.push({q:x.q,age:1e6,protect:false,queueOnly:false});
    list.splice(j--,1);
   }
  }
 }
 let baseCount=0;
 const protectedCount=Math.max(floor-baseReview,Math.min(floor,n-done-(done>0&&picks.some(p=>p.flags.includes('重点'))?0:1)));
 for(;baseCount<protectedCount&&picks.length<n;baseCount++)if(!pick(base,'基础'))break;
 const need=Math.max(1,Math.round((n-done-floor)*.45));
 const freshHigh=high.filter(x=>x.q.keys.some(k=>info.high.has(k)&&day-(h.lastK.get(k)??-1e6)>=7));
 for(let i=0;i<need&&picks.length<n;i++)if(!pick(freshHigh,'重点'))break;
 while(picks.length<n){
  if(pick(base,'基础')||pick(high,'重点','同级换点')||pick(base,'基础','基础放宽轮换',true)||pick(high,'重点','同级换点',true))continue;
  const rest=delayed.filter(x=>!blocked(x.q)&&!x.protect&&!x.queueOnly&&x.age>1).sort((a,b)=>Number(b.age>=7&&b.age<1e6)-Number(a.age>=7&&a.age<1e6)||b.age-a.age);
  if(!rest.length){
   const alt=delayed.filter(x=>!blocked(x.q)&&!x.protect&&!x.queueOnly).sort((a,b)=>b.age-a.age)[0];
   if(alt){add(alt.q,'基础','原池补位','无可换句题 · 放宽跨日限制');continue}
   break;
  }
  add(rest[0].q,'基础','原池补位','同级和基础新题不足 · 间隔抽检');
 }
 const orders=picks.map(p=>shuffle(model.index.get(p.id).options,rand));
 const task=taskObject(info,settings,'D2',picks,orders,shortage(n,picks.length,info.pool.length));
 task.rule={version:policy.version,mode,protection,floor,capacity,scheduled:done,pressure:poolPressure,throttle};
 return task;
}



export const evidenceVersion='cf3-attempt.1';
export function ordinal(timestamp){
 const t=new Date(timestamp);return Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())/86400000;
}
export function adapt(model,g,now,studentId='local',versions=model.versions){
 checkVersions(versions);checkVersions(model.versions);
 if(!g||g.practice?.version!==locked.practiceVersion)throw Error('未知档案练习版本');
 const day=ordinal(now),events=[],seen=new Set(),unknown=[],exposed=new Set();
 const tagged=g.cf3Evidence;
 // 仅此版本的原始事件能明确证明来源、时间和是否提示。旧近期数组缺少这些元数据。
 const common={studentId,contentVersion:locked.contentVersion,practiceVersion:locked.practiceVersion};
 function emit(type,id,extra={}){
  const q=model.index.get(id);
  events.push({...common,attemptId:null,questionId:id,timestamp:null,correct:null,hintUsed:null,questionMode:q?.mode??null,
   directTeachingPointIds:q?[...q.keys]:[],contextId:q?.independent?q.lines[0]:null,evidenceType:type,
   trustedVersion:type==='verified_attempt',...extra});
 }
 function exposure(id){if(model.index.has(id))exposed.add(id);else unknown.push(id)}
 if(tagged?.version===evidenceVersion&&Array.isArray(tagged.events)){
  const duplicate=new Set(),byId=new Map();
  for(const x of tagged.events){
   if(!x?.attemptId)continue;
   const raw=JSON.stringify(x);
   if(byId.has(x.attemptId)&&byId.get(x.attemptId)!==raw)duplicate.add(x.attemptId);
   byId.set(x.attemptId,raw);
  }
  for(const x of tagged.events){
   if(!x||!model.index.has(x.questionId)||x.contentVersion!==locked.contentVersion||x.practiceVersion!==locked.practiceVersion||x.studentId!==studentId){
    unknown.push(x?.questionId??null);continue;
   }
   if(typeof x.attemptId!=='string'||!x.attemptId||duplicate.has(x.attemptId)||typeof x.correct!=='boolean'||typeof x.hintUsed!=='boolean'||
    !Number.isSafeInteger(x.timestamp)||x.timestamp<=0||x.timestamp>=+now){unknown.push(x.questionId);continue}
   if(seen.has(x.attemptId))continue;
   seen.add(x.attemptId);
   emit('verified_attempt',x.questionId,{attemptId:x.attemptId,timestamp:x.timestamp,correct:x.correct,hintUsed:x.hintUsed});
  }
 }else if(tagged)throw Error('证据版本不符');
 for(const [id,p]of Object.entries(g.questionProgress||{}))if(p?.attempts>0||p?.recentAttempts?.length)exposure(id);
 for(const id of g.practice.mastered||[])exposure(id);
 for(const t of Object.values(g.dailyTasks||{}))for(const id of t.completedIds||[])exposure(id);
 const r=g.practice.round;
 if(r)for(let i=0;i<(r.answers||[]).length;i++)exposure(r.queue[i].id);
 for(const id of exposed)emit('question_exposure',id,{contentVersion:null,practiceVersion:null});
 const wrong=new Set(g.practice.wrong||[]);
 for(const id of wrong)if(model.index.has(id))emit('legacy_wrong',id,{contentVersion:null,practiceVersion:null});else unknown.push(id);
 emit('aggregate',null,{contentVersion:null,practiceVersion:null,answered:g.practice.answered??null,totalCorrect:g.practice.correct??null});
 const attempts=events.filter(x=>x.evidenceType==='verified_attempt'&&ordinal(x.timestamp)<day).sort((a,b)=>a.timestamp-b.timestamp).map(x=>({id:x.questionId,day:ordinal(x.timestamp),correct:x.correct,hint:x.hintUsed,attemptId:x.attemptId}));
 return {events,attempts,unknown,day,studentId,evidenceVersion};
}
export function fromEvidence(model,input,rules,info){
 if(input.evidenceVersion!==evidenceVersion)throw Error('证据版本不符');
 const h=historyState(model,input.attempts,input.day,rules);
 for(const x of input.events){
  if(x.evidenceType==='question_exposure')h.progress[x.questionId]=true;
  if(x.evidenceType==='legacy_wrong'&&!h.lastQ.has(x.questionId))h.wrong.add(x.questionId);
 }
 return h;
}
// 仅供试用页在一次真实作答的同一份新快照中追加，不从历史汇总生成。
export function appendAttempt(next,id,correct,now,studentId='local'){
 const old=next.cf3Evidence;
 if(old&&old.version!==evidenceVersion)throw Error('未知证据版本');
 if(next.practice.version!==locked.practiceVersion||typeof correct!=='boolean')throw Error('作答版本不符');
 const record={studentId,contentVersion:locked.contentVersion,practiceVersion:locked.practiceVersion,
  questionId:id,correct,timestamp:+now,hintUsed:false,attemptId:[next.revision,+now,id].join('/')};
 next.cf3Evidence={version:evidenceVersion,events:[...(old?.events||[]),record]};
}






export const defaultSwitch=Object.freeze({recommendationEnabled:false});
export function taskShape(t){
 const {date,grade,volume,learningScope,books,dailyTarget,target,questionIds,distribution,orders,completedIds,correctCount,createdAt,startedAt,completedAt,status}=t;
 return {date,grade,volume,learningScope,books,dailyTarget,target,questionIds,distribution,orders,completedIds,correctCount,createdAt,startedAt,completedAt,status};
}
export function configured(p,now,seed){
 const volume=p.grade[0]+p.volume.slice(-2,-1);
 return {volume,scope:volume==='九下'?'cumulative':p.learningScope,target:p.dailyTarget,day:ordinal(now),seed,profile:'local'};
}
export function createShadow(model,rules,source,bank,life,now,seed,algorithm='D2',versions=locked,revisit=[]){
 checkVersions(versions);checkVersions(model.versions);
 if(algorithm!=='D2'||bank.version!==locked.practiceVersion)throw Error('候选版本不一致');
 // An external sentence contributes evidence for its anchor, but is never
 // drawn as a textbook question or offered as an ordinary single.
 if(!model.transfersIndexed){
  for(const q of bank.transfers){
   const root=model.index.get(q.root);
   if(!root?.keys.includes(q.transfer))throw Error('迁移考点不匹配');
   model.index.set(q.id,{...root,id:q.id,options:q.options,lines:['outside/'+q.transfer],keys:[q.transfer]});
  }
  model.transfersIndexed=true;
 }
 const cfg=configured(source.profile,now,seed),info=candidatePool(model,cfg);
 const evidence=adapt(model,source,now,'local',versions),h=fromEvidence(model,evidence,rules,info);
 let raw=chooseD2(model,info,h,info.ctx,{revisit});
 if(revisit.length && (raw.shortage||!revisit.every((id,i)=>raw.questionIds[i]===id))){
  raw=chooseD2(model,info,h,info.ctx);
 }else if(revisit.length)raw.revisitIds=revisit;
 const t=taskShape({...raw,date:life.localDay(now),createdAt:+now}),map=new Set(info.pool.map(q=>q.id));
 if(raw.revisitIds)t.revisitIds=raw.revisitIds;
 // 用候选学生系统的原函数核对合法题、题序与选项。完整档案校验留在原保存路径。
 const original=new Map(raw.picks.map(x=>[x.id,x]));
 const prefix=raw.revisitIds?.length||0;
 const lockedIds=new Set(raw.picks.filter(p=>['到期','薄弱'].includes(p.lane)).map(p=>p.id));
 const random=seedStream(seed+3917);
 const preferred=q=>{
  const row=model.index.get(q.id);
  return (row.keys.some(k=>info.high.has(k))?-3:0)+(h.lastQ.has(q.id)?2:0)
   +(h.wrong.has(q.id)?-3:0)+(row.keys.every(k=>h.stable.has(k))?24:0);
 };
 const active=info.pool.filter(q=>!q.keys.every(k=>h.stable.has(k)) &&
   !(q.independent&&h.states.has(q.keys[0])&&!h.due.has(q.keys[0])));
 const pool=active.map(q=>bank.all.get(q.id));
 const result=dailyMix(source,bank,t.date,t.questionIds.map(id=>bank.all.get(id)),pool,random,
   {books:t.books,prefix,locked:lockedIds,rank:preferred});
 t.mixVersion=1;
 const orders=new Map(t.questionIds.map((id,i)=>[id,t.orders[i]]));
 t.questionIds=result.map(q=>q.id);
 t.orders=result.map(q=>orders.get(q.id)||shuffle(q.options,random));
 t.distribution={single:0,meaning:0,usage:0};
 raw.picks=result.map(q=>{
  t.distribution[q.mode]++;
  if(q.transfer)map.add(q.id);
  return original.get(q.id)||pickInfo(model.index.get(q.id),'基础','词类调整',h,info,q.transfer?'课外迁移':'同册换题');
 });
 if(new Set(t.questionIds).size!==t.target||t.orders.length!==t.target)throw Error('任务不完整');
 t.questionIds.forEach((id,i)=>{
  const q=bank.all.get(id),order=t.orders[i];
  if(!map.has(id)||!life.eligible(bank,q,t.books)||new Set(order).size!==q.options.length||order.length!==q.options.length||
    order.some(v=>!q.options.includes(v))||!q.options.includes(q.answer))throw Error('题库不相符');
 });
 return {task:t,meta:{...versions,evidenceVersion,algorithm,implementation:algorithm==='D2'?policy.version:'CF2-frozen',date:t.date,seed,reasons:raw.picks,rule:raw.rule,shortage:raw.shortage}};
}
export function ensureWithSwitch(g,bank,quiz,now,life,config=defaultSwitch,make,random=Math.random,notify=()=>{}){
 const date=life.localDay(now);
 if(g.dailyTasks[date])return g.dailyTasks[date];
 if(config.recommendationEnabled===true){
  try{
   checkVersions(config.versions);
   if(config.implementation!==policy.version)throw Error('推荐策略不匹配');
   const shadow=make(),t=shadow.task;
   checkVersions(shadow.meta);
   if(shadow.meta.evidenceVersion!==evidenceVersion||shadow.meta.implementation!==policy.version||
      t.date!==date||t.dailyTarget!==g.profile.dailyTarget||t.target!==t.dailyTarget||shadow.meta.shortage)throw Error('任务容量或版本异常');
   const r={date,count:0,target:t.target,valid:false,completedAt:null};
   const probe={...g,dailyTasks:{...g.dailyTasks,[date]:t},dailyRecords:{...g.dailyRecords,[date]:r}};
   life.validate(probe,bank);
   g.dailyTasks[date]=t;g.dailyRecords[date]=r;
   return t;
  }catch(err){notify(err.message)}
 }
 return life.ensureTask(g,bank,quiz,now,random);
}

export const rules={"min":4,"distinct":3,"delay":4,"firstDays":1,"basicDays":4,"stableDays":14};
export async function fetchProjection(signal){
 const r=await fetch('./selection.json?v=d2841e15933d',{credentials:'omit',cache:'force-cache',redirect:'error',signal,priority:'low'});
 if(!r.ok)throw Error('推荐资源不可用');
 const buf=await r.arrayBuffer();
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!=='d2841e15933d1dd21f6a16c49fd2ee21500586c4130a7f9212d0b6a58877c8c1')throw Error('推荐资源不匹配');
 return buf;
}
export async function projection(bank,bytes){
 if(bank.version!==locked.practiceVersion||bank.contentVersion!==locked.contentVersion)throw Error('版本不兼容');
 const buf=bytes||await fetchProjection(AbortSignal.timeout(5000));
 const x=JSON.parse(new TextDecoder().decode(buf));
 for(const q of x.questions)q.options=bank.all.get(q.id).options;
 return buildIndex(x);
}
