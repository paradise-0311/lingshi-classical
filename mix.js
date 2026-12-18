import {weights, excerpts} from './transfer-data.js?v=d4d654c4b6b0';

// Each additional context has a stable ID for each eligible textbook anchor.
// Neither the original answer nor the anchor is replaced in stored attempts.
export function addTransfers(all) {
  const extras=[];
  for(const [point,text,reason,source,other,links] of excerpts){
    for(const [root,id] of links){
      const base=all.get(root);
      if(!base || base.mode!=='single' || base.w.kind!=='实词' || all.has(id))throw Error('课内依据不符');
      const anchor=base.parts[0],word=base.w.term,at=text.lastIndexOf(word);
      const choices=[base.choiceLabels[base.answer],...other];
      if(at<0 || new Set(choices).size!==3)throw Error('迁移题校验失败');
      const part={id,w:base.w,work:anchor.work,sense:anchor.sense,semantic:anchor.semantic,
        text,spans:[[at,at+word.length]],source,anchor,reason};
      const q={id,mode:'single',w:base.w,parts:[part],transfer:point,root,
        options:['a','b','c'],answer:'a',choiceLabels:{a:choices[0],b:choices[1],c:choices[2]},
        prompt:text.indexOf(word)!==at?'第二个“'+word+'”在这里是什么意思？':'',reason};
      extras.push(q);all.set(id,q);
    }
  }
  return extras;
}
const real=q=>q.w.kind==='实词';
export function realTarget(book,n,g,bank,day) {
  const [a,b]=weights[book]||[307,388];
  const unit=n*a/b;
  if(!g)return Math.round(unit);
  // Only completed tasks under this policy count. Do not collect a backlog
  // when a student misses a day or switches grade, scope or target.
  let total=0,count=0;
  for(const t of Object.values(g.dailyTasks)){
    if(t.date>=day||!t.mixVersion||t.status!=='completed'||t.volume!==g.profile.volume||
       t.learningScope!==g.profile.learningScope||t.target!==n||t.questionIds.length!==n)continue;
    total+=t.questionIds.filter(id=>real(bank.all.get(id))).length;count++;
  }
  return Math.max(Math.floor(unit),Math.min(Math.ceil(unit),Math.round((count+1)*n*a/b)-total));
}

function space(items,prefix){
  const order=items.slice(0,prefix), rest=items.slice(prefix);
  const words=rest.filter(real),particles=rest.filter(q=>!real(q));
  const count=particles.length;
  // Keep the reserved opening intact. Spread longer comparisons across the rest.
  let last=order.length&&!real(order.at(-1));
  for(let i=0;i<rest.length;i++){
    const due=Math.round((i+1)*count/rest.length)>count-particles.length;
    const next=(!words.length || due&&!last) ? particles.shift() : words.shift();
    order.push(next);last=!real(next);
  }
  return order;
}

// The recommender owns review priority. Adjust only unreserved positions,
// preferring unused words, then alternate contexts, then familiar lines.
export function balance(items,pool,target,{prefix=0,locked=new Set(),recent=new Set(),extras=[],
    progress={},rank=()=>0,random=Math.random}={}){
  const picked=items.slice(),n=picked.length;
  const used=new Set(picked.flatMap(q=>q.parts.map(p=>p.text)));
  const repeats=q=>q.parts.some(p=>recent.has(p.text));
  const canUse=q=>q.parts.every(p=>!used.has(p.text));
  const limit=Math.floor(n/5);
  let transfers=0;
  // Keep a promised next-day question exactly. For a later review of a
  // previously tested single with no other textbook sentence, test the same
  // learning point in a different, independently checked passage.
  for(let i=prefix;i<n&&transfers<limit;i++){
    const q=picked[i];
    if(!locked.has(q.id)||!real(q)||q.mode!=='single'||!progress[q.id])continue;
    const alt=extras.find(x=>x.root===q.id&&!progress[x.id]&&canUse(x)&&!repeats(x));
    if(!alt||pool.some(x=>x.mode==='single'&&x.w.id===q.w.id&&x.parts[0].sense===q.parts[0].sense&&
       x.id!==q.id&&!repeats(x)&&canUse(x)))continue;
    used.delete(q.parts[0].text);used.add(alt.parts[0].text);picked[i]=alt;transfers++;
  }
  const ranked=pool.map(q=>({q,score:rank(q)+random()})).sort((a,b)=>a.score-b.score);
  function replace(index,wantReal,avoidRecent){
    const old=picked[index];
    old.parts.forEach(p=>used.delete(p.text));
    const terms=new Set(picked.filter((_,j)=>j!==index).map(q=>q.w.id));
    let best,cost=Infinity;
    for(const {q,score} of ranked){
      if(real(q)!==wantReal||!canUse(q)||q===old)continue;
      const penalty=score+(terms.has(q.w.id)?12:0)+(repeats(q)?100:0);
      if(penalty<cost){cost=penalty;best=q}
    }
    if(wantReal&&transfers<limit&&(!best||repeats(best))){
      const fresh=extras.filter(q=>canUse(q)&&!repeats(q)&&!terms.has(q.w.id));
      fresh.sort((a,b)=>(progress[a.id]?.lastAttemptAt||0)-(progress[b.id]?.lastAttemptAt||0));
      if(fresh.length){best=fresh[0];transfers++}
    }
    if(best&&(!avoidRecent||!repeats(best)))picked[index]=best;
    picked[index].parts.forEach(p=>used.add(p.text));
    return picked[index]!==old;
  }
  let delta=target-picked.filter(real).length;
  const free=picked.map((q,i)=>({q,i})).filter(({q,i})=>i>=prefix&&!q.transfer&&!locked.has(q.id));
  free.sort((a,b)=>Number(repeats(b.q))-Number(repeats(a.q))||rank(b.q)-rank(a.q)||b.i-a.i);
  for(const {i,q} of free){
    if(!delta)break;
    if(real(q)===(delta>0))continue;
    if(replace(i,delta>0,false))delta+=delta>0?-1:1;
  }
  for(const {i,q} of free){
    if(q===picked[i]&&repeats(q))replace(i,real(q),true);
  }
  return space(picked,prefix);
}

export function dailyMix(g,bank,day,items,pool,random,opts={}){
  const books=opts.books, target=realTarget(books.at(-1),items.length,g,bank,day);
  const recent=new Set();
  for(const date of Object.keys(g.dailyTasks).filter(d=>d<day).sort().slice(-2)){
    for(const id of g.dailyTasks[date].completedIds)
      for(const p of bank.all.get(id).parts)recent.add(p.text);
  }
  const progress=g.questionProgress;
  // One passage can have multiple textbook anchors. Cool it down by
  // passage, even after a change of scope or a correction in another view.
  const cutoff=new Date(day+'T00:00:00');
  cutoff.setDate(cutoff.getDate()-6);
  const cooling=new Set(bank.transfers.filter(q=>progress[q.id]?.lastAttemptAt>=+cutoff).map(q=>q.transfer));
  const extras=bank.transfers.filter(q=>!cooling.has(q.transfer)&&books.includes(bank.works[q.parts[0].work].book));
  const wrong=new Set(g.practice.wrong);
  const rank=q=>wrong.has(q.id)?-2:progress[q.id]?2:0;
  return balance(items,pool,target,{recent,progress,random,extras,rank,...opts});
}
