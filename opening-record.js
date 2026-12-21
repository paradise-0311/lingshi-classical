import {answer,check,shuffle} from './quiz-core.js?v=a63138821a66';
import {eligible,localDay} from './growth.js?v=9256cb80211b';
import {realTarget} from './mix.js?v=873e4b89bd79';
import {ensureTask,recordAttempt} from './recommendation.js?v=c86263861156';

// Only invoked for the very first task. Keep the recommender's choices wherever
// possible. A pair or a different question over the same line is also a repeat.
export function pinOpening(task,bank,items,orders) {
  check(!task.completedIds.length && !task.revisitIds?.length && task.status==='ready' &&
    task.target===task.dailyTarget && items.length===2);
  const selected=[], lines=new Set(), terms=new Set(items.map(q=>q.term));
  const add=q=>{selected.push(q);for(const p of q.parts)lines.add(p.text)};
  const allowed=q=>!q.transfer && eligible(bank,q,task.books) &&
    q.parts.every(p=>!lines.has(p.text) && !terms.has(p.w.term));
  for(const item of items){
    const q=bank.all.get(item.id),p=q?.parts[0];
    check(q?.mode==='single' && q.w.kind==='实词' && q.w.term===item.term &&
      p.text===item.text && !lines.has(p.text) && bank.works[p.work].book===task.books.at(-1) &&
      bank.works[p.work].title===item.title && q.answer===item.answer && q.reason===item.reason &&
      q.options.length===3 && q.options.every(k=>q.choiceLabels[k]===item.labels[k]));
    add(q);
  }
  const real=realTarget(task.books.at(-1),task.target);
  const planned=task.questionIds.map(id=>bank.all.get(id));
  const originalOrders=new Map(task.questionIds.map((id,i)=>[id,task.orders[i]]));
  const left={'实词':real-2,'虚词':task.target-real};
  // Prefer retaining comparisons when the opener has already filled single slots.
  const extra=planned.filter(q=>q.mode==='single'&&q.w.kind==='实词'&&allowed(q));
  const drop=Math.max(0,planned.filter(q=>q.w.kind==='实词'&&allowed(q)).length-left['实词']);
  const skip=new Set(extra.slice(0,drop));
  for(const q of planned){
    if(!skip.has(q)&&left[q.w.kind]>0&&allowed(q)){add(q);left[q.w.kind]--}
  }
  if(selected.length<task.target){
    const pool=shuffle([...bank.all.values()].filter(q=>left[q.w.kind] && allowed(q)));
    for(const q of pool){
      if(left[q.w.kind]>0 && allowed(q)){add(q);left[q.w.kind]--}
      if(selected.length===task.target)break;
    }
  }
  check(selected.length===task.target && !left['实词'] && !left['虚词']);
  task.questionIds=selected.map(q=>q.id);
  task.orders=selected.map((q,i)=>i<2?orders[i]:originalOrders.get(q.id)||shuffle(q.options));
  task.distribution={single:0,meaning:0,usage:0};
  for(const q of selected)task.distribution[q.mode]++;
}

// The normal GrowthStore is the sole writer of grades. A pending choice is
// consumed only once even when a tab reloads between saving and clearing it.
export async function mergeOpening(store,bank,entry,items,guard) {
  const {started,token,orders,answers,profile}=entry;
  const now=new Date(started),date=localDay(now);
  check(entry.content===bank.contentVersion && !store.issue && store.data);
  const g=structuredClone(store.data);
  const fresh=!g.profile;
  let task=g.dailyTasks[date];
  if(fresh){
    check(!task && !g.practice.answered && !g.practice.round &&
      !Object.keys(g.dailyTasks).length && !Object.keys(g.questionProgress).length);
    g.profile={...profile,createdAt:started,updatedAt:started};
    task=await ensureTask(g,bank,g.practice,now);
    pinOpening(task,bank,items,orders);
    task.opening=token;
    task.status='started';task.startedAt=started;
  }
  check(task?.opening===token && task.target===profile.dailyTarget &&
    items.every((q,i)=>task.questionIds[i]===q.id &&
      JSON.stringify(task.orders[i])===JSON.stringify(orders[i])));
  const credits=[];
  for(const [i,{value,at}] of answers.entries()){
    const id=items[i].id,q=bank.all.get(id);
    if(task.completedIds.includes(id))continue;
    check(localDay(new Date(at))===date && task.completedIds.length===i && !g.practice.round);
    const completed=g.practice.completed;
    g.practice.round={review:false,index:0,answers:[],queue:[{id,order:task.orders[i]}]};
    answer(g.practice,q,value,at);
    g.practice.round=null;
    g.practice.completed=completed;
    await recordAttempt(g,id,value===q.answer,new Date(at),bank);
    credits.push(task.completedIds.length);
  }
  guard();
  if(fresh || credits.length)await store.save(g);
  for(const pos of credits){const id=task.completedIds[pos-1],i=items.findIndex(q=>q.id===id);if(i>=0&&answers[i])window.czScore?.bank(bank.all.get(id),answers[i].value,'daily')}
  return {fresh,credits};
}
