import {seventh,inspectPaper} from './final-seven.js?v=b88b2fa7c757';
export function inspectLegacy(code,raw){
  const pool=code==='七上'?undefined:termPool(code);
  if(pool===null)throw Error('bad_archive');
  return inspectPaper(raw,pool);
}
import {termPool} from './final-terms.js?v=958268ded6cb';
import {answer, begin, check, fresh, next, shuffle} from './quiz-core.js?v=f91f5f651ca6';
import {priority, excluded, version} from './term-points.js?v=be2d59594b1d';

const names = {mixed:'综合练习',real:'高频实词',particle:'易混虚词',poly:'一词多义',pair:'跨篇迁移'};
const kinds = ['real','particle','poly','pair'];
const key = (window.czSlot.space+"term.v1");

// Scope is checked on every quotation, including distractors. A cumulative
// round uses the exam-priority grades of its end term, never a future term.
export function catalogue(bank, book, cumulative) {
  const terms = Object.keys(priority), last = terms.indexOf(book);
  check(bank.version === version && last >= 0);
  const allowed = new Set(cumulative ? terms.slice(0,last+1) : [book]);
  const focus = new Set(priority[book]), skip = new Set(excluded);
  const groups = {real:[],particle:[],poly:[],pair:[]}, senses = new Map();
  for (const q of bank.all.values()) {
    if(q.transfer||q.extra)continue;
    if (skip.has(q.id) || !q.parts.every(p=>allowed.has(bank.works[p.work].book))) continue;
    if (q.form) groups.particle.push(q);
    else if (q.mode === 'meaning') {
      if (q.parts[0].work !== q.parts[1].work) groups.pair.push(q);
    } else if (q.w.kind === '实词') {
      if (focus.has(q.id)) groups.real.push(q);
      if (q.w.labels.length > 1) {
        if (!senses.has(q.w.id)) senses.set(q.w.id,[]);
        senses.get(q.w.id).push(q);
      }
    }
  }
  const contrasts = new Map();
  for (const pool of senses.values()) for (const q of pool) {
    const p = q.parts[0];
    const other = pool.filter(a => {
      const b = a.parts[0];
      return b.text !== p.text && b.semantic !== p.semantic && b.sense !== p.sense &&
        b.w.labels[b.sense] !== p.w.labels[p.sense];
    });
    if (other.length) {
      groups.poly.push(q);
      contrasts.set(q.id,other);
    }
  }
  return {groups,contrasts};
}

const balanced = ['pair','poly','particle','real','pair','poly','particle','real','particle','real'];
// Select scarce formats before adding single sentences. Prefer different
// words and opposite comparison answers while keeping every line distinct.
export function choose(groups, topic, avoid=[], random=Math.random) {
  const plan = topic === 'mixed' ? balanced : Array(5).fill(topic);
  const recent = new Set(avoid);
  let best=[], bestScore=-1;
  for (let pass=0;pass<12;pass++) {
    const used = new Set(), words = new Set(), rows=[];
    let previous, complex=0, score=0;
    const take = kind=>{
      let pick, top=-1;
      for (const q of groups[kind]) {
        if (q.parts.some(p=>used.has(p.text))) continue;
        let value = random() + (recent.has(q.id)?0:4) + (words.has(q.w.id)?0:3);
        if (kind==='pair' && previous!==undefined && previous!==q.answer) value+=6;
        if (kind==='particle' && q.mode==='usage' && complex<(topic==='mixed'?1:2)) value+=8;
        if (value>top) { pick=q; top=value; }
      }
      if (!pick) return;
      if (kind==='pair') previous=pick.answer;
      if (pick.mode==='usage') complex++;
      pick.parts.forEach(p=>used.add(p.text));
      words.add(pick.w.id);
      rows.push({kind,q:pick});
      score+=top;
    };
    plan.forEach(take);
    if (topic==='mixed') {
      for (const k of ['particle','real','poly','particle','real','particle','real','particle','real','particle']) {
        if (rows.length>=plan.length) break;
        take(k);
      }
    }
    score+=rows.length*100+new Set(rows.map(r=>r.kind)).size*40;
    if (score>bestScore) {best=rows; bestScore=score}
    if (best.length===plan.length && (topic!=='mixed' || new Set(best.map(r=>r.kind)).size===4)) break;
  }
  return topic==='mixed' ? shuffle(best,random) : best;
}

export function validSession(saved,bank) {
  const {book,cumulative,topic,labels,record,phase,retry} = saved;
  check(typeof cumulative==='boolean' && Object.hasOwn(names,topic) && typeof retry==='boolean');
  check(['active','paused','result'].includes(phase) && record.version===bank.version);
  const {groups}=catalogue(bank,book,cumulative);
  const {queue,index,answers}=record.round;
  check(Array.isArray(queue) && queue.length>=1 && queue.length<=(topic==='mixed'?10:5));
  check(Array.isArray(labels) && labels.length===queue.length && Number.isInteger(index) && index>=0 && index<queue.length);
  check(Array.isArray(answers) && [index,index+1].includes(answers.length));
  check(phase!=='result'||answers.length===queue.length);
  const used=new Set(), clean=fresh(bank.version);
  clean.round={queue,index:0,answers:[],review:false};
  queue.forEach(({id,order},i)=>{
    const q=bank.all.get(id), kind=labels[i];
    check(q && kinds.includes(kind) && (topic==='mixed'||kind===topic) && groups[kind].includes(q));
    check(Array.isArray(order) && order.length===q.options.length && new Set(order).size===order.length &&
      order.every(v=>q.options.includes(v)) && q.parts.every(p=>!used.has(p.text)));
    q.parts.forEach(p=>used.add(p.text));
    if(i<answers.length) answer(clean,q,answers[i]);
    if(i<index) next(clean);
  });
  return {book,cumulative,topic,labels,record:clean,phase,retry};
}

export function createReview({bank,books,profile,el,button,show,message,confirmAction,renderQuote,play,finishEntry,prepare,
  poolFor=code=>code==='七上'?undefined:termPool(code)}) {
  const param=new URLSearchParams(location.search).get('book');
  const choices=books.concat({code:'中考'});
  const explicit=choices.find(b=>b.code===(param==='九下'?'中考':param));
  const initial=explicit || books.find(b=>b.volume===profile?.volume) || books[0];
  const locationKey=()=>window.czSlot.space+'final.scope.v2.'+(profile?.createdAt??'guest');
  let book=initial.code, cumulative=false, session, limited=false;
  const scopeKey=()=>cumulative&&book!=='九下'?'累计'+book:book==='九下'&&cumulative?'中考':book;
  function restoreScope(){
    if(explicit){
      cumulative=book==='九上'&&new URLSearchParams(location.search).get('scope')==='all';
      return;
    }
    let prev;
    try{prev=sessionStorage.getItem(locationKey())||localStorage.getItem(locationKey())}catch{}
    if(!prev){
      try{
        const old=JSON.parse(localStorage.getItem((window.czSlot.space+"seven.v1.")+(profile?.createdAt??'guest')));
        if(old?.active)book='七上';
        else if(book==='九下')book='中考';
      }catch{}
      return;
    }
    const target=prev.replace(/^累计/,'');
    if(choices.some(b=>b.code===target)){
      book=target;cumulative=prev.startsWith('累计')&&!['七上','九下','中考'].includes(target);
    }
  }
  restoreScope();
  // Keep unfinished legacy scopes resumable without creating new sessions there.
  function normalScope(){
    if(book==='九下'){book='中考';cumulative=false}
    else if(book!=='九上')cumulative=false;
  }
  function oldScope(){
    return book==='九下'||(cumulative&&book!=='九上');
  }
  function remember(){
    if(!profile&&window.czSlot.active)return;
    try{sessionStorage.setItem(locationKey(),scopeKey())}catch{}
    try{localStorage.setItem(locationKey(),scopeKey())}catch{}
  }
  const engines=new Map();
  let preparing=false;
  async function firstStart(code,type,n,again){
    if(preparing||code!==scopeKey())return;
    preparing=true;
    try{
      profile=await prepare(code);
      engines.clear();
      if(code!==scopeKey())return menu();
      remember();
      practice().start(type,n,again);
    }catch{
      message('尚未保存学习设置。请返回首页检查本机记录后再试。');
    }finally{preparing=false}
  }
  function practice(code=scopeKey()){
    if(!engines.has(code)){
      const pool=poolFor(code);
      if(pool===null)throw Error('复习范围不存在');
      engines.set(code,seventh({profile,el,button,show,message,back:menu,pool,finishEntry,
        prepare:(...args)=>firstStart(code,...args)}));
    }
    return engines.get(code);
  }
  const round=()=>session.record.round;
  const warn=()=>message(practice().notice()|| (limited?'浏览器无法保存本轮进度，刷新或离开页面后进度会丢失。':''));
  function save(){
    if (limited) return;
    try { sessionStorage.setItem(key,JSON.stringify(session)); }
    catch { limited=true; try{sessionStorage.removeItem(key)}catch{} warn(); }
  }
  function run(){
    session.phase='active';
    book=session.book;
    cumulative=session.cumulative;
    save(); play(session.record);
  }
  function launch(rows,topic,retry=false){
    if (!rows.length) return;
    if (session?.phase==='paused') {
      return confirmAction('开始新一轮','开始后将替换尚未完成的期末练习。',()=>{
        session=undefined;
        launch(rows,topic,retry);
      });
    }
    const record=fresh(bank.version);
    begin(record,rows.map(r=>r.q));
    session={book,cumulative,topic,labels:rows.map(r=>r.kind),record,retry};
    window.czStudy?.(retry?'final_retry':'final_start');
    run();
  }
  function menu(){
    if(session?.phase==='result'){
      try{sessionStorage.removeItem(key)}catch{limited=true}
      session=undefined;
    }
    normalScope();
    remember();
    const scopeName=cumulative?'七上至'+book:book;
    const heading=book==='中考'?'中考复习':scopeName+' · 期末复习';
    document.documentElement.dataset.volume=book==='中考'?'九下':book;
    const box=el('section',undefined,'panel term-menu final-route');
    const head=el('div',undefined,'route-landscape');
    const actions=el('div',undefined,'route-body');
    const switcher=button('切换册次',booksView,'route-switch');
    const select=button('自主选练',custom,'route-custom');
    if(cumulative)head.classList.add('route-long');
    head.append(el('h1',heading),switcher);
    practice().home(actions);
    actions.append(select);
    const legacy=book==='中考'?'九下':['七下','八上','八下'].includes(book)?'累计'+book:'';
    if(legacy){
      const resume=practice(legacy).paused();
      if(resume)actions.append(button(legacy==='九下'?'继续上次九下练习':'继续上次跨册练习',()=>{
        book=legacy.replace(/^累计/,'');
        cumulative=legacy.startsWith('累计');
        remember();resume();
      },'light term-resume'));
    }
    box.append(head,actions);
    show(box);warn();
    function panel(title,content,back,origin){
      const sub=el('section',undefined,'panel term-menu final-picker');
      const top=el('div',undefined,'route-landscape');
      function cancel(){back();document.querySelector(origin)?.focus({preventScroll:true})}
      if(title.startsWith('七上至'))top.classList.add('route-long');
      top.append(button('返回',cancel,'route-back'),el('h1',title));
      sub.append(top,content);
      sub.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancel()}};
      sub.tabIndex=-1;sub.setAttribute('aria-label',title);
      show(sub);sub.focus({preventScroll:true});warn();
    }
    function custom(){
      const actions=el('div',undefined,'route-choices');
      if(session?.phase==='paused'){
        actions.append(button('继续'+session.book+' · '+names[session.topic],run,'light term-resume'));
      }
      practice().menu(actions);
      panel(scopeName+' · 自主选练',actions,menu,'.route-custom');
    }
    function choose(code,value){
      book=code;cumulative=value;
      menu();
    }
    function booksView(){
      const tabs=el('div',undefined,'term-books');
      tabs.setAttribute('role','group');tabs.setAttribute('aria-label','教材册次');
      for(const {code} of choices.filter(b=>b.code!=='九下')){
        const tab=button(code==='中考'?'九下（中考）':code,()=>{
          if(code!=='九上')return choose(code,false);
          const ranges=el('div',undefined,'term-scope');
          for(const value of [false,true]){
            const item=button(value?'七上至'+code:'仅本册',()=>choose(code,value),'term-range');
            if(book===code&&value===cumulative)item.setAttribute('aria-current','true');
            ranges.append(item);
          }
          panel(code+' · 复习范围',ranges,booksView,'.term-book[data-book="'+code+'"]');
        },'term-book');
        tab.dataset.book=code;
        if(book===code)tab.setAttribute('aria-current','true');
        tabs.append(tab);
      }
      panel('切换册次',tabs,menu,'.route-switch');
    }
  }
  function result(){
    session.phase='result';save();
    const r=round(), rows=r.queue.map(({id},i)=>({kind:session.labels[i],q:bank.all.get(id)}));
    const missed=rows.filter(({q},i)=>q.answer!==r.answers[i]);
    const box=el('section',undefined,'panel report term-result');
    box.append(el('h1',missed.length?'本轮复习完成':'全部答对'));
    if(missed.length) box.append(button('重练本轮错题',()=>launch(shuffle(missed),session.topic,true),'solid'));
    box.append(button('再练一轮',()=>{
      const {groups}=catalogue(bank,book,cumulative);
      launch(choose(groups,session.topic,r.queue.map(x=>x.id)),session.topic);
    },missed.length?'light':'solid'),button('返回期末复习',menu,'link'));
    if(window.czSlot.active)box.append(button('我的成绩',()=>location.assign('./rank.html'),'link'));
    show(box);
  }
  function open(returnCode){
    window.czDialogs?.();
    if(returnCode){
      book=returnCode.replace(/^累计/,'');
      cumulative=book!==returnCode;
      if(!practice().resume())menu();
      return;
    }
    window.czStudy?.('final_open');
    // The guest's initial book is a one-time hint. Changing books and
    // refreshing mid-round must restore the actual round.
    const directMenu=new URLSearchParams(location.search).get('menu')==='home';
    if(explicit||directMenu){
      const url=new URL(location.href);
      url.searchParams.delete('book');url.searchParams.delete('scope');url.searchParams.delete('menu');
      history.replaceState(history.state,'',url);
    }
    let raw;
    try {raw=sessionStorage.getItem(key)} catch {limited=true}
    if (raw) {
      try {session=validSession(JSON.parse(raw),bank)}
      catch { menu(); message('上次期末练习无法恢复，请重新选题。');return; }
      if (!explicit || explicit.code===session.book) {
        if(session.phase!=='paused'){book=session.book;cumulative=session.cumulative;}
        if(session.phase==='active') return run();
        if(session.phase==='result') return result();
      } else if(session.phase==='active') {
        session.phase='paused';save();
      }
    }
    if(!explicit&&oldScope()&&!directMenu&&practice().resume())return;
    normalScope();
    remember();
    if(!directMenu&&practice().resume())return;
    menu();
  }
  function context(q,box){
    if (q.form) {
      const indices=round().queue[round().index].order;
      const source=p=>'《'+bank.works[p.work].title.replace(/^《|》$/g,'')+'》';
      const parts=[];
      if(q.form==='sense') parts.push(source(q.parts[0]));
      else {
        if(q.form==='match') parts.push('例句 '+source(q.parts[0]));
        indices.forEach((v,i)=>{
          const group=q.form==='groups'?q.parts.slice(v*2,v*2+2):[q.parts[v+Number(q.form==='match')]];
          parts.push('ABCD'[i]+' '+group.map(source).join('、'));
        });
      }
      box.append(el('p',parts.join('　'),'source term-source'));
    }
    if(session.labels[round().index]!=='poly') return;
    const other=catalogue(bank,book,cumulative).contrasts.get(q.id);
    const lines=new Set(round().queue.flatMap(x=>bank.all.get(x.id).parts.map(p=>p.text)));
    const alt=other.find(a=>!lines.has(a.parts[0].text)) || other[0];
    const p=alt.parts[0], block=el('details',undefined,'term-contrast');
    block.append(el('summary','“'+p.w.term+'”的另一种意思'),renderQuote(p,0,false),
      el('p',p.w.labels[p.sense]+'。'+p.reason,'usage-reason'));
    box.append(block);
  }
  return {
    open,context,heading:i=>names[session.labels[i]],
    leave(){
      if (round().answers.length===round().queue.length) return result();
      session.phase='paused';save();menu();
    },
    submit(q,value){
      answer(session.record,q,value);save();
      if(!session.retry)window.czScore?.bank(q,value,scopeKey()==='中考'?'entrance':'custom');
      if(round().answers.length===1) window.czStudy?.('final_first');
      if(round().answers.length===round().queue.length) window.czStudy?.('final_complete');
      play(session.record,true);
    },
    advance(){
      if(round().answers.length===round().queue.length) return result();
      next(session.record);save();play(session.record);
    }
  };
}
