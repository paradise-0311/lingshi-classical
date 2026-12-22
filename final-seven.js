import {lessons,pairs,cross,passages} from './final-seven-data.js?v=b96b2c2b9b61';
import {shuffle} from './quiz-core.js?v=f91f5f651ca6';

const types={mixed:'综合练习',real:'期末实词',particle:'虚词辨析',poly:'一词多义',pair:'课内跨篇',outside:'课外迁移',weak:'薄弱词巩固'};
const numerals='一二三四五六';
const initialBank={lessons,pairs,cross,passages};
const name=i=>'第'+numerals[i]+'套';
const ident=(type,n)=>type==='mixed'?'set'+n:type;
const block=(list,n,count)=>list.slice(n*count,(n+1)*count);
function batch(qs) {
  return {ids:qs.map(q=>q.id),orders:qs.map(q=>q.translate?[]:shuffle(q.choices.map((_,i)=>i))),
    answers:[],step:0,submitted:false,draft:''};
}
function validRun(r,key,sets,lookup){
  if(!r || !Object.hasOwn(types,r.type)|| !sets.includes(r.n)||ident(r.type,r.n)!==key||
     !Array.isArray(r.blocks)||!r.blocks.length||r.blocks.length>24||
     !Number.isInteger(r.i)||!r.blocks[r.i])return false;
  return r.blocks.every(b=>{
    if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>4||
       !Number.isInteger(b.step)||!b.ids[b.step]||!Array.isArray(b.orders)||
       !Array.isArray(b.answers)||typeof b.draft!=='string'||
       typeof b.submitted!=='boolean'||typeof b.guided!=='boolean')return false;
    return b.ids.every((id,i)=>{
      const q=lookup.get(id),v=b.answers[i];
      return q && (q.passage||'')===b.passage && Array.isArray(b.orders[i]) &&
        (q.translate ? (v==null||typeof v==='boolean') :
         (b.orders[i].slice().sort().join(',')===q.choices.map((_,i)=>i).join(',')&&
          ((Number.isInteger(v)&&v>=0&&v<q.choices.length)||(!b.submitted&&v==null))));
    });
  });
}
const clean=()=>({runs:{},done:[],seen:[],attempts:{},used:[],focus:0,active:''});
export function inspectPaper(raw,pool=initialBank){
  const {lessons,pairs,cross,passages,count=4}=pool;
  const items=[...lessons,...pairs,...cross,...passages.flatMap(p=>p.questions)];
  return load(JSON.parse(raw),Array.from({length:count},(_,i)=>i),new Map(items.map(q=>[q.id,q])));
}
function load(data,sets,lookup){
  if(!Array.isArray(data.done)||!Array.isArray(data.seen)||!Array.isArray(data.used)||
    !sets.includes(data.focus)||!data.runs||!data.attempts||typeof data.attempts!=='object'||typeof data.runs!=='object'||
    (data.active!==''&&(!Object.hasOwn(data.runs,data.active)||typeof data.active!=='string'))||
    !Object.entries(data.runs).every(([key,r])=>validRun(r,key,sets,lookup))) throw Error();
  return data;
}
export function seventh({profile,el,button,show,message,back,pool=initialBank,finishEntry,prepare}){
  const {lessons,cross,pairs,passages,inside=12,outside=3,count=4,drill=12}=pool;
  const sets=Array.from({length:count},(_,i)=>i);
  const exam=pool.key==='中考';
  const typeLabel=type=>type==='real'&&exam?'中考实词':type==='real'&&pool.key==='九下'?'九下实词':types[type];
  const items=[...lessons,...pairs,...cross,...passages.flatMap(p=>p.questions)];
  const lookup=new Map(items.map(q=>[q.id,q]));
  const texts=new Map(passages.map(p=>[p.id,p]));
  const key=(pool.key?(window.czSlot.space+"finals.v2.")+pool.key+'.':(window.czSlot.space+"seven.v1."))+(profile?.createdAt??'guest');
  let data=clean(),area,previous=null,issue='',r;
  try{
    area=localStorage;
    previous=window.czSlot.active&&!profile?null:area.getItem(key);
    if(previous)data=load(JSON.parse(previous),sets,lookup);
  }catch{
    area=null;
    issue=previous?'上次期末进度无法读取，已保留原记录。本次练习仅在当前页面有效。':'浏览器无法保存期末进度，离开页面后进度会丢失。';
  }
  function save(){
    if(area)try{
      if(!window.czSlot.current()||window.czSlot.active&&!profile)throw Error('stale');
      if(area.getItem(key)!==previous){
        area=null;
        issue='其他页面已更新期末进度。当前页面不再保存，请刷新读取新进度。';
      }else{
        // Any new save ends the one-time restoration window for this paper.
        delete data.recovered;
        const next=JSON.stringify(data);
        area.setItem(key,next);previous=next; if(profile)window.czSlot.changed();
      }
    }catch{
      area=null;issue='期末进度保存失败。刷新或离开后，本次更改会丢失。';
    }
    message(issue);
  }
  // The same passage can be practised under the book and cumulative tabs.
  // Keep saved answers independent, but never count a reread as first exposure.
  function readElsewhere(id){
    if(!pool.key)return false;
    const other=pool.key==='中考'?'九下':pool.key==='九下'?'中考':
      pool.key.startsWith('累计')?pool.key.slice(2):'累计'+pool.key;
    try{
      const sibling=JSON.parse(area.getItem((window.czSlot.space+"finals.v2.")+other+'.'+(profile?.createdAt??'guest')));
      return !!sibling?.seen?.includes(id);
    }catch{return true}
  }
  const current=()=>r.blocks[r.i];
  // The entry contains the exact block plan and option counts for every set.
  // Keep one round throughout. Only fill missing question text in place.
  function defer(action){
    if(!pool.more || pool.more.ready)return false;
    const panel=el('div',undefined,'notice');
    const status=el('p','正在读取后续题目…');
    status.setAttribute('role','status');
    const retry=button('重新加载',()=>wait(true),'outline');
    const links=el('div');
    links.append(button('返回复习菜单',back,'link'));
    panel.append(status,retry,links);
    show(panel);message(issue);
    let attempt=0;
    function wait(manual){
      const token=++attempt;
      retry.hidden=true;
      status.textContent='正在读取后续题目…';
      const current=()=>token===attempt && panel.isConnected && window.czSlot.current();
      const slow=setTimeout(()=>{
        if(current()){status.textContent='后续题目加载较慢。';retry.hidden=false}
      },5000);
      pool.more.load(manual).then(ok=>{
        clearTimeout(slow);
        if(!current())return;
        if(ok)return action();
        status.textContent='后续题目加载失败，请重试。';
        retry.hidden=false;
      });
    }
    wait(false);
    return true;
  }
  const leave=()=>{data.last=data.active;data.active='';save();back()};
  const missed=(run=r)=>run.blocks.flatMap(b=>b.ids.filter((id,i)=>lookup.get(id).translate?b.answers[i]===false:b.answers[i]!==0));
  // A separate slot keeps the completed sets intact. Review only previously missed words.
  function weakItems(){
    return items.filter(q=>{
      const log=data.attempts[q.id];
      return !q.translate&&log&&(log.missed||!log.first||!log.last);
    });
  }
  function start(type,n,again){
    if((type!=='mixed'||again)&&defer(()=>start(type,n,again)))return;
    if(window.czSlot.active&&!profile)return prepare(type,n,again);
    if(window.czSlot.active&&(!area||!window.czSlot.current()))return message(issue||'请刷新后继续练习。');
    const slot=ident(type,n);
    const saved=data.runs[slot];
    data.last=slot;
    if(type==='mixed')data.focus=n;
    if(saved&&!saved.done&&!again){r=saved;data.active=slot;save();return draw()}
    const blocks=[];
    function add(qs){
      const passage=qs[0].passage||'', p=texts.get(passage);
      blocks.push({...batch(qs),passage,guided:!!p?.guide,seen:p?data.seen.includes(passage):false});
    }
    if(again){
      const ids=new Set(again);
      for(const b of saved.blocks){
        const qs=b.ids.filter(id=>ids.has(id)).map(id=>lookup.get(id));
        if(qs.length)add(qs);
      }
    }else{
      if(type==='weak'){
        const last=new Set(saved?.blocks.flatMap(b=>b.ids));
        const selected=shuffle(weakItems()).sort((a,b)=>Number(last.has(a.id))-Number(last.has(b.id))).slice(0,drill);
        const groups=new Map();
        for(const q of selected){
          const k=q.passage||q.id;
          if(!groups.has(k))groups.set(k,[]);
          groups.get(k).push(q);
        }
        for(const qs of groups.values())add(qs);
      }
      if(type==='mixed')block(lessons,n,inside).forEach(q=>add([q]));
      if(type==='real'||type==='particle'||type==='poly'||type==='pair'){
        const pool=type==='poly'?pairs:type==='pair'?cross:lessons.filter(q=>q.kind===type);
        // Avoid recent stems, prioritise evidence across multiple papers and rotate weak items.
        const weight=q=>Number(!data.used.includes(q.id))*16+Number(data.attempts[q.id]?.last===false)*8+
          Math.min(3,q.frequency||0);
        const candidates=shuffle(pool).sort((a,b)=>weight(b)-weight(a));
        const chosen=[],words=new Set();
        for(const q of candidates)if(!words.has(q.word)){words.add(q.word);chosen.push(q)}
        for(const q of [...chosen,...candidates.filter(x=>!chosen.includes(x))].slice(0,drill))add([q]);
      }
      if(type==='outside'||type==='mixed'){
        // Keep the last set's passages out of the separate drills until all sets are done.
        const available=data.done.length===count?passages:passages.slice(0,(count-1)*outside);
        const read=new Set(available.filter(p=>data.seen.includes(p.id)||readElsewhere(p.id)).map(p=>p.id));
        const byFreshness=(a,b)=>Number(read.has(a.id))-Number(read.has(b.id));
        const extras=passages.slice(count*outside).filter(p=>!data.seen.includes(p.id)&&!Object.values(data.runs).some(v=>v.type==='mixed'&&v.blocks.some(b=>b.passage===p.id)));
        const group=type==='outside'?shuffle(available).sort(byFreshness).slice(0,drill/4):
          block(passages,n,outside).map(p=>!data.done.includes(n)&&!p.guide&&data.seen.includes(p.id)&&extras.length?extras.shift():p);
        group.forEach(p=>add(p.questions));
      }
    }
    r={type,n,i:0,blocks,retry:!!again,done:false,first:false};
    data.runs[slot]=r;data.active=slot;
    window.czStudy?.(again?'final_retry':'final_start');
    save();draw();
  }
  // Only compare an attested sense. For 之, a shared pronoun point does not
  // make two different antecedents interchangeable.
  const equivalentWording=new Set(['p01-1','p02-1','p12-2','p13-1','p13-2']);
  function anchorFor(q){
    if(q.anchor)return {quotes:[q.anchor]};
    if(!q.passage||!q.point||q.translate)return;
    return lessons.find(t=>t.point===q.point&&t.word===q.word&&
      (t.choices[0]===q.choices[0]||equivalentWording.has(q.id)));
  }
  function citations(q){
    return q.passage?[[texts.get(q.passage).title,q.quote]]:q.quotes;
  }
  function resultStyle(wrong){
    if(!wrong.length)return 'scroll';
    return wrong.some(id=>anchorFor(lookup.get(id)))?'paired':'recall';
  }
  function sealTitle(info){
    const clear=!info.wrong.length;
    const title=clear?(info.retry?'错题已订正':'本轮全对'):(info.retry?'重练完成':'本轮复习完成');
    const inscription=clear?(info.retry?'精益求精':'一气呵成'):
      info.layout==='paired'?'温故知新':'学而时习';
    const art=el('div',undefined,'title-art'),stamp=el('div',undefined,'imprint');
    if(info.retry)stamp.classList.add('corrected');
    const seal=el('span',inscription,'seal');
    stamp.append(seal);
    const glint=el('span',undefined,'ink-flecks');
    glint.setAttribute('aria-hidden','true');
    stamp.append(glint);
    art.append(el('h1',title),stamp);
    return art;
  }
  function recallEntry(q){
    const entry=el('details',undefined,'vocab'),line=el('summary');
    const label=q.translate?'译':q.displayWord||q.word;
    const char=el('span',label,'grid-character');
    if(label.length>1)char.classList.add(label.length>2?'phrase':'multi');
    const center=el('div',undefined,'vocab-main');
    center.append(el('b',q.translate?'参考译文':q.choices[0],'word-meaning'));
    for(const [title,text] of citations(q)){
      const row=el('div',undefined,'result-example');
      row.append(quote(text,'line-text'),el('span',title,'attribution'));
      center.append(row);
    }
    if(q.translate)center.append(el('p',q.model,'translation-model'));
    line.append(char,center,el('i',undefined,'caret'));
    entry.append(line,el('p',q.why,'reveal'));
    return entry;
  }
  function recallList(questions){
    const list=el('div',undefined,'vocabulary');
    for(const q of questions.slice(0,3))list.append(recallEntry(q));
    if(questions.length>3){
      const rest=el('details',undefined,'more-entries'),toggle=el('summary','展开其余错题');
      rest.ontoggle=()=>{toggle.textContent=rest.open?'收起其余错题':'展开其余错题'};
      rest.append(toggle,...questions.slice(3).map(recallEntry));
      list.append(rest);
    }
    return list;
  }
  function readingLine(label,[source,text]){
    const unit=el('div',undefined,'reading-line'),head=el('div',undefined,'line-top');
    head.append(el('span',label,'location'),el('span',source,'attribution'));
    unit.append(head,quote(text,'line-text'));
    return unit;
  }
  function comparison(questions){
    // Open on a true pair while keeping every wrong item accessible, including translations.
    const list=questions.slice().sort((a,b)=>Number(!!anchorFor(b))-Number(!!anchorFor(a)));
    const panel=el('div',undefined,'compare'),switcher=el('div',undefined,'word-switch');
    const lines=el('div',undefined,'pair-lines');
    lines.setAttribute('aria-live','polite');
    const labels=list.map(q=>q.translate?'译句':q.displayWord||q.word);
    const choose=list.length>3||new Set(labels).size!==list.length;
    function short(q){return !choose&&list.length<3&&!q.translate&&q.choices[0].length<=5}
    function display(idx){
      const q=list[idx],anchor=anchorFor(q);
      if(!choose&&list.length>1)Array.from(switcher.children).forEach((t,i)=>t.setAttribute('aria-pressed',i===idx));
      lines.replaceChildren();
      if(!q.translate&&!short(q))lines.append(el('b',q.choices[0],'full-meaning'));
      if(anchor)lines.append(readingLine('课内',anchor.quotes[0]));
      for(const cite of citations(q))lines.append(readingLine(q.passage?'课外':'课内',cite));
      if(q.translate){
        const tr=el('div',undefined,'reading-line');
        tr.append(el('b','参考译文','translation-tag'),el('p',q.model,'translation-model'));
        lines.append(tr);
      }else if(!anchor)lines.append(el('p',q.why,'context-why'));
    }
    if(choose){
      const pick=el('select',undefined,'choose-word');
      pick.setAttribute('aria-label','切换错题');
      const names=list.map((q,i)=>labels[i]+'　'+citations(q)[0][0]);
      names.forEach((name,i)=>{
        const alike=names.filter(label=>label===name).length;
        const pos=names.slice(0,i).filter(label=>label===name).length;
        const option=el('option',name+(alike>1?'（'+numerals[pos]+'）':''));
        option.value=String(i);pick.append(option);
      });
      pick.onchange=()=>display(pick.selectedIndex);
      switcher.append(pick);
    }else{
      switcher.setAttribute('role','group');switcher.setAttribute('aria-label','原句对读');
      list.forEach((q,i)=>{
        const tab=list.length>1?button('',()=>display(i),'word-toggle'):el('div',undefined,'word-toggle');
        tab.append(el('b',labels[i]));
        if(short(q))tab.append(el('span',q.choices[0]));
        switcher.append(tab);
      });
    }
    panel.append(switcher,lines);display(0);return panel;
  }
  function resultCard(info,animate){
    const wrap=el('section',undefined,'term-result seven-result'+(animate?' landing':''));
    const sheet=el('div',undefined,'endpaper '+info.layout);
    const body=el('div',undefined,'end-body'),actions=el('div',undefined,'finish-actions');
    const row=el('div',undefined,'finish-line'),retry=info.wrong.length>0;
    const list=(retry?info.wrong:info.ids.slice(0,2)).map(id=>lookup.get(id));
    if(info.layout==='recall')body.append(recallList(list));
    if(info.layout==='paired')body.append(comparison(list));
    if(retry)row.append(button('重练错题',info.redo,'solid'));
    if(info.more)row.append(button(info.label,info.more,retry?'light':'solid'));
    if(row.childElementCount)actions.append(row);
    const links=el('div',undefined,'result-links');
    const target=button(exam?'返回中考复习':'返回期末复习',leave,row.childElementCount?'link':'solid link');
    if(row.childElementCount)links.append(target);else actions.append(target);
    if(area&&profile&&previous&&!issue)finishEntry?.(links,{kind:exam?'exam':'final',
      code:pool.key||'七上',raw:previous,created:profile.createdAt},retry?row.firstChild:null);
    if(window.czSlot.active)links.append(button('我的成绩',()=>location.assign('./rank.html'),'link'));
    if(links.childElementCount)actions.append(links);
    body.append(actions);sheet.append(sealTitle(info),body);wrap.append(sheet);
    return wrap;
  }
  function countFinal(n,done){
    if(!profile||!area||!window.czSlot.active)return;
    const at=Date.now(),key=new Date(at+28800000).toISOString().slice(0,10);
    if(!data.studyDays||typeof data.studyDays!=='object'||Array.isArray(data.studyDays))data.studyDays={};
    const d=data.studyDays[key];
    if(!d||!Number.isSafeInteger(d.n))data.studyDays[key]={first:at,n:0,done:0,retry:0};
    const row=data.studyDays[key];
    row.n+=n;
    if(done)row[r.retry?'retry':'done']++;
  }

  function finish(){
    const fresh=!r.done;
    if(fresh){
      countFinal(0,true);
      window.czScore?.paper(pool.key||'七上',r,lookup);
      r.done=true;
      if(r.type==='mixed'&&!r.retry&&!data.done.includes(r.n))data.done.push(r.n);
      save();
    }
    const wrong=missed(),mixed=r.type==='mixed',next=mixed?r.n+1:r.n;
    const info={wrong,ids:r.blocks.flatMap(b=>b.ids),layout:resultStyle(wrong),retry:r.retry,
      redo:()=>start(r.type,r.n,wrong),
      label:mixed?'进入'+name(next):'再练一轮',
      more:mixed&&next>=count?null:()=>{if(mixed)data.focus=next;start(r.type,next)}};
    show(resultCard(info,fresh));
    message(issue);
  }
  function record(){
    const b=current(),p=texts.get(b.passage);
    b.ids.forEach((id,i)=>{
      const q=lookup.get(id);
      if(q.translate)return;
      window.czScore?.term(pool.key||'七上',r,q,b.answers[i]);
      const correct=b.answers[i]===0,old=data.attempts[id],point=q.point;
      const distinct=!old&&!r.retry&&!b.guided&&!b.seen;
      const anchor=point&&lessons.find(t=>t.point===point&&data.attempts[t.id]?.first);
      const priorPoint=point&&items.some(t=>t.point===point&&data.attempts[t.id]?.transfer!=null);
      data.attempts[id]={first:old?old.first:correct,last:correct,missed:!correct||!!old?.missed||old?.last===false,
        transfer:old?old.transfer:p&&distinct&&anchor&&!priorPoint?correct:null};
      if(!p)data.used=data.used.filter(x=>x!==id).concat(id).slice(-2*drill);
    });
    if(!r.first){r.first=true;window.czStudy?.('final_first')}
  }
  function advance(){
    if(r.i===r.blocks.length-1){window.czStudy?.('final_complete');return finish()}
    r.i++;save();draw();
  }
  function quote(x,cls='quote'){
    const node=el('p',undefined,cls),[left,right]=x.split('[');
    node.append(left);
    if(right){
      const [highlight,end]=right.split(']');
      node.append(el('mark',highlight),end);
    }
    return node;
  }
  function notes(text){
    const row=el('p',undefined,'seven-notes');
    // Keep the original wording, but avoid orphaning a gloss on the previous line.
    for(const part of text.match(/[^。]+。?/gu)||[]){
      const item=el('span'),sep=part.indexOf('，');
      if(sep>0&&sep<=7)item.append(el('b',part.slice(0,sep)),part.slice(sep));
      else item.append(part);
      row.append(item);
    }
    return row;
  }
  function submit(){
    const b=current();
    if(b.submitted)return;
    countFinal(b.ids.filter(id=>!lookup.get(id).translate).length,false);
    b.submitted=true;record();save();draw(true);
  }
  function review(box,b,p){
    const tail=el('div',undefined,'seven-nav');
    let self=-1;
    if(p)box.append(el('h2','核对答案','seven-title'));
    for(const [i,id] of b.ids.entries()){
      const q=lookup.get(id),a=b.answers[i],ok=a===0;
      if(p)box.append(quote(q.quote,'seven-cite'));
      const f=el('section',undefined,'seven-answer '+(q.translate?'translation':ok?'right':'wrong'));
      if(q.translate){
        self=i;
        if(b.draft.trim())f.append(el('p','我的译文　'+b.draft));
        f.append(el('h2','参考译文'),el('p',q.model));
      }else{
        const verdict=el('h2',ok?'正确':'错误','seven-verdict grade '+(ok?'pass':'miss'));
        const row=el('div',undefined,'grade-line');
        row.append(verdict,el('span',ok?q.choices[a]:'正确答案：'+q.choices[0],'answer-key'));
        f.append(row);
        if(!ok)f.append(el('p','你的选择：'+q.choices[a],'seven-choice'));
      }
      f.append(el('p',q.why));
      box.append(f);
    }
    if(p)box.append(el('p',p.bridge[0]+'　'+p.bridge[1],'seven-bridge'));
    const label=r.i===r.blocks.length-1?'完成练习':r.blocks[r.i+1].passage?(p?'下一篇':'开始课外迁移'):'下一题';
    if(self>=0){
      const decide=value=>{
        b.answers[self]=value;
        if(!data.translations)data.translations={};
        data.translations[b.ids[self]]=value;
        advance();
      };
      tail.append(button('译文需再练',()=>decide(false),'light'),button('译对了',()=>decide(true)));
    }else tail.append(button(label,advance));
    box.append(tail);
  }
  function draw(justAnswered=false){
    if((r.done||r.type!=='mixed'||r.retry||!lookup.get(current().ids[0]).ask)
        &&defer(()=>draw(justAnswered)))return;
    if(r.done)return finish();
    const b=current(),p=texts.get(b.passage),q=lookup.get(b.ids[b.step]);
    if(p&&!b.opened){
      b.opened=true;b.seen=data.seen.includes(p.id)||readElsewhere(p.id);
      if(!data.seen.includes(p.id))data.seen.push(p.id);
      save();
    }
    const root=el('article',undefined,'practice seven-practice');
    const head=el('div',undefined,'topline'),prog=el('progress');
    const total=r.blocks.reduce((sum,g)=>sum+g.ids.length,0);
    const pos=r.blocks.slice(0,r.i).reduce((sum,g)=>sum+g.ids.length,0)+(b.submitted?b.ids.length:b.step+1);
    head.append(el('span',r.retry?'错题重练':r.type==='mixed'?name(r.n)+' · '+(p?'课外':'课内'):typeLabel(r.type),'seven-mode'),
      el('span',pos+' / '+total,'seven-count'),button('暂停',leave,'link'));
    prog.max=total;prog.value=pos;prog.setAttribute('aria-label','本轮进度');
    root.append(head,prog);
    const layout=el('div',undefined,'panel paper seven-paper'+(p?' has-text':''));
    const box=el('section',undefined,'seven-questions');
    if(p){
      root.classList.add('reading-set');
      const piece=el('section',undefined,'seven-reading');
      piece.append(el('h1',p.title));
      const excerpt=q.quote.replace(/[\[\]]/g,'').replace(/。$/,'');
      const highlighted=b.submitted||!p.text.includes(excerpt)?p.text:p.text.replace(excerpt,'['+excerpt+']');
      piece.append(quote(highlighted,'seven-passage'),notes(p.notes));
      if(b.guided&&!b.submitted)piece.append(el('p',p.bridge[0]+'　'+p.bridge[1],'seven-bridge'));
      layout.append(piece);
    }else{
      box.append(el('h1',q.ask,'seven-title'));
      for(const [src,x] of q.quotes){
        const frame=el('div',undefined,'quotation');
        frame.append(el('p',src,'source'),quote(x));box.append(frame);
      }
    }
    if(b.submitted){
      box.classList.add('is-review');
      review(box,b,p);
      const first=box.querySelector('.seven-answer:not(.translation)');
      if(first && justAnswered){
        first.classList.add('just-graded');
        first.setAttribute('role','status');
        first.tabIndex=-1;
      }
    }
    else{
      if(p){
        const h=el('h2',undefined,'seven-title');
        h.append(el('span',String(b.step+1).padStart(2,'0'),'seven-number'),el('span',q.ask));
        box.append(h,quote(q.quote,'seven-cite seven-focus'));
      }
      const nav=el('div',undefined,'seven-nav');
      if(b.step>0)nav.append(button('上一问',()=>{b.step--;save();draw()},'light'));
      function forward(){if(b.step===b.ids.length-1)submit();else{b.step++;save();draw()}}
      const next=button(b.step===b.ids.length-1?'提交本篇':'下一问',forward);
      if(q.translate){
        const field=el('textarea');
        field.setAttribute('aria-label','我的译文');field.rows=4;field.maxLength=400;field.value=b.draft;
        field.placeholder='在这里写下译文，也可以口译';
        field.oninput=()=>{b.draft=field.value;save()};
        box.append(field);
        next.textContent=b.draft.trim()?'提交本篇':'已口译，核对';
        field.addEventListener('input',()=>{next.textContent=field.value.trim()?'提交本篇':'已口译，核对'});
      }else{
        const opts=el('div',undefined,'seven-options');
        for(const [i,v] of b.orders[b.step].entries()){
          const btn=button('',()=>{
            if(b.submitted)return;
            b.answers[b.step]=v;
            if(!p)return submit();
            for(const node of opts.children)node.setAttribute('aria-pressed',node===btn);
            next.disabled=false;save();
          },'option');
          btn.setAttribute('aria-pressed',b.answers[b.step]===v);
          btn.append(el('span','ABCDE'[i]),el('span',q.choices[v]));opts.append(btn);
        }
        next.disabled=b.answers[b.step]==null;
        box.append(opts);
      }
      if(p){nav.append(next);box.append(nav)}
    }
    layout.append(box);root.append(layout);show(root);message(issue);
    if(justAnswered)box.querySelector('.just-graded')?.focus({preventScroll:true});
    if(p&&(b.step>0||b.submitted)&&window.innerWidth<=760){
      // Keep reading accessible above the question without returning to its beginning.
      const gap=box.getBoundingClientRect().top;
      window.scrollTo(0,Math.max(0,gap-36));
    }
  }
  // One next step per scope. A paused round always wins over a new assignment.
  function nextStep(){
    const last=data.runs[data.active]||data.runs[data.last]||data.runs[ident('mixed',data.focus)];
    const recent=[last,...Object.values(data.runs).reverse()].filter(Boolean);
    const paused=recent.find(run=>!run.done);
    if(paused)return {...paused,label:'继续复习'};
    for(const run of recent){
      const pending=missed(run).filter(id=>lookup.get(id).translate?data.translations?.[id]!==true:data.attempts[id]?.last!==true);
      if(pending.length)return {...run,again:pending,label:'重练错题'};
    }
    const n=sets.find(i=>!data.done.includes(i));
    if(n!==undefined)return {type:'mixed',n,label:data.done.length?'开始下一套':'开始复习'};
    if(weakItems().length)return {type:'weak',n:0,complete:true,label:'巩固薄弱词'};
    return {type:'mixed',n:0,complete:true,label:'再练一轮'};
  }
  function home(actions){
    pool.more?.load();
    const step=nextStep(),{type,n,again,complete,label}=step;
    const mixed=type==='mixed';
    const title=el('h2',undefined,'route-heading');
    const caption=complete?'全部完成':mixed?name(n):'专项练习';
    title.append(el('span',caption,'route-caption'),el('span',complete?'综合练习':typeLabel(type),'route-name'));
    actions.append(title);
    if(mixed||complete){
      const path=el('div',undefined,'route-track'),states=[];
      path.setAttribute('role','img');
      for(const i of sets){
        const done=data.done.includes(i),now=!complete&&i===n;
        const dot=el('span',done?'成':'','route-dot'+(done?' stamped':'')+(now?' current':''));
        dot.setAttribute('aria-hidden','true');
        path.append(dot);
        states.push(name(i)+(now?'当前':done?'已完成':'未完成'));
      }
      path.setAttribute('aria-label',states.join('，'));
      actions.append(path);
    }
    const main=button(label,()=>start(type,n,again),'solid route-go');
    main.dataset.topic=type;
    main.append(el('span',undefined,'route-arrow'));
    actions.append(main);
  }
  function menu(actions){
    const group=el('div',undefined,'seven-sets'+(exam?' exam-sets':''));
    group.setAttribute('role','group');group.setAttribute('aria-label','综合练习套次');
    const category=el('h2','综合练习','option-heading');
    category.append(el('span','每套 '+(inside+outside*4)+' 题','term-size'));
    for(const i of sets){
      const old=data.runs[ident('mixed',i)],more=old&&!old.done;
      const tab=button(name(i),()=>start('mixed',i),'seven-tab');
      tab.dataset.topic='mixed';
      if(more)tab.append(el('span','继续','set-resume'));
      else if(data.done.includes(i)){
        tab.append(el('span','成','set-seal'));tab.setAttribute('aria-label',name(i)+' 已完成，重新练习');
      }
      group.append(tab);
    }
    const topics=el('div',undefined,'route-topics');
    for(const type of ['outside','real','particle','poly','pair']){
      const old=data.runs[type],more=old&&!old.done;
      const btn=button('',()=>start(type,more?old.n:data.focus),'term-choice');
      btn.dataset.topic=type;
      const size=more?(old.retry?'继续订正':'继续'):type==='outside'?(drill/4)+' 篇 · '+drill+' 题':drill+' 题';
      btn.append(el('strong',typeLabel(type)),el('span',size,'term-size'));
      topics.append(btn);
    }
    actions.append(category,group,el('h2','专项练习','option-heading'),topics);
  }
  function paused(){
    const step=nextStep();
    if(!step.blocks||step.done)return null;
    return ()=>start(step.type,step.n);
  }
  return {menu,start,notice:()=>issue,home,paused,resume(){
    r=data.runs[data.active];
    if(!r)return false;
    pool.more?.load();
    draw();return true;
  }};
}
