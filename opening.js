import {starters,content} from './opening-data.js?v=5d8220ff6e2b';
import {shuffle} from './quiz-core.js?v=f91f5f651ca6';
import {localDay} from './growth.js?v=842cbba34cc0';

const $=s=>document.querySelector(s);
const day=e=>localDay(new Date(e.started));
const code=p=>p.grade[0]+p.volume.slice(-2,-1);
const metric=(...args)=>window.czStudy?.(...args);
const draftKey=(window.czSlot.space+"opening.1");
function read(){try{return localStorage.getItem(draftKey)}catch{return null}}
function put(e){
  const value=JSON.stringify(e);
  try{localStorage.setItem(draftKey,value);return read()===value}catch{return false}
}
function drop(e){
  try{if(read()===JSON.stringify(e))localStorage.removeItem(draftKey)}catch{}
}
export function newOpening(profile){
  const items=starters[code(profile)];
  const token=Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
  const entry={content,token,profile:{...profile},started:Date.now(),
    orders:items.map(q=>shuffle(Object.keys(q.labels))),answers:[]};
  if(read()!==null || !put(entry))return null;
  return entry;
}
export function restoreOpening(key,clean){
  const raw=read();
  if(!raw)return;
  try{
    const e=JSON.parse(raw),p=e.profile,book=code(p),items=starters[book];
    if(e.content!==content || !items || typeof e.token!=='string'||!/^\d+-\d+-\d+$/.test(e.token) ||
       p.grade!==book[0]+'年级'||p.volume!==p.grade+book[1]+'册'||
       !['current_volume','cumulative'].includes(p.learningScope)||![5,10,15].includes(p.dailyTarget)||
       !Number.isSafeInteger(e.started)||e.started<1||!Number.isFinite(+new Date(e.started))||
       !Array.isArray(e.orders)||e.orders.length!==2||!e.orders.every((a,i)=>Array.isArray(a)&&a.length===3&&
         new Set(a).size===3&&a.every(v=>typeof v==='string'&&Object.hasOwn(items[i].labels,v)))||
       !Array.isArray(e.answers)||e.answers.length>2||!e.answers.every(({value,at},i)=>
         Number.isSafeInteger(at)&&localDay(new Date(at))===day(e)&&e.orders[i].includes(value)))throw Error();
    if(!clean){
      const head=JSON.parse(localStorage.getItem(key)),t=head?.dailyTasks?.[day(e)];
      if(!t || t.opening!==e.token || sessionStorage.getItem(key+'.temporary')!==null ||
        e.answers.length<=t.completedIds.length){drop(e);return}
    }
    if(day(e)!==localDay()&&!e.answers.length){drop(e);return}
    return e;
  }catch{try{if(read()===raw)localStorage.removeItem(draftKey)}catch{}}
}

function el(tag,text,cls){
  const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;
}
function action(name,fn,id){
  const b=el('button',name);b.type='button';b.id=id;b.onclick=fn;return b;
}

// Executed in the homepage HTML, independent of the full bank and analytics.
export function openPair(entry,api,resumed=false){
  const items=starters[code(entry.profile)],goal=entry.profile.dailyTarget;
  const info={mode:'daily',kind:'single',goal,store:'local',inline:true};
  const start=performance.now(),section=el('section');
  section.id='opening';section.className='frame';
  document.documentElement.dataset.volume=code(entry.profile);
  for(const s of ['#profile','#startup','#home','#reader','#change-profile','#storage-note','#alert']){const part=$(s);if(part)part.hidden=true}
  $('main').append(section);
  const home=action('学习首页',exit,'opening-home');
  home.className='return';
  $('.bar').append(home);
  let index=Math.min(1,entry.answers.length),done=-1,running=false,error='',conflict=false,delayed=false,
      transient=false,quitting=false,leaving=false,observed=resumed,hidden=false,temporary=false;
  const expired=()=>day(entry)!==localDay();
  const elapsed=()=>performance.now()-start;
  let ready=false, waitStart, waitTimer, reported=false,slow=false;
  const retry=action('重新加载',()=>{
    if(running||!error||conflict)return;
    if(!ready)metric('followup_retry',{step:entry.answers.length===2?'after2':'pair'});
    if(!transient&&!api.retry())return;
    error='';update();flush();
  },'pair-retry');
  const reopen=action('重新读取',()=>location.reload(),'pair-reopen');
  const temp=action('临时练习',()=>{if(!running&&api.temporary()){temporary=true;info.store='temporary';error='';flush()}},'pair-temp');
  const msg=el('span');msg.setAttribute('role','status');msg.setAttribute('aria-atomic','true');
  const status=el('div',null,'pair-status');status.append(msg,retry,reopen,temp);
  const next=action('下一题',()=>{
    if(leaving || !entry.answers[index] || expired())return checkDay();
    if(index===0){index=1;render();return}
    if(done!==2||conflict||!api.current())return stale();
    leaving=true;next.disabled=true;next.textContent='正在打开下一题…';
    home.remove();
    api.continueTask();
  },'next');
  next.className='ink';
  function exit(){
    if(leaving)return;
    if(!entry.answers.length)metric('first_leave',{...info,via:'quit'});
    quitting=true;update();
    if(done===entry.answers.length || conflict)return finish();
    if(!running&&!error)flush();
  }
  function finish(){
    if(leaving)return;
    leaving=true;
    home.remove();
    api.home();
  }
  function stale(){
    conflict=true;
    error='另一页面已更新进度，请重新读取。';
    update();
  }
  function checkDay(){
    if(!expired())return;
    quitting=true;update();
    if(done===entry.answers.length)return finish();
    if(!running&&!error)flush();
  }
  function update(){
    const waiting=done<entry.answers.length,blocked=index===1&&waiting;
    // Count waiting for the exercise bank after both answers, not normal saves.
    if(leaving||quitting||conflict||ready){
      clearTimeout(waitTimer);
      if(done===2&&reported&&!leaving&&!quitting&&!conflict){
        metric('followup_resolved',{elapsed:performance.now()-waitStart});
        reported=false;
      }
    }else if(blocked&&entry.answers.length===2&&waitStart===undefined){
      waitStart=performance.now();
      waitTimer=setTimeout(()=>{
        if(ready||quitting||leaving||conflict)return;
        reported=true;
        metric('followup_wait',{step:'after2'});
        waitTimer=setTimeout(()=>{if(!ready&&!quitting&&!leaving&&!conflict){slow=true;update()}},5500);
      },1000);
    }
    next.hidden=!entry.answers[index] || blocked || quitting || conflict;
    retry.hidden=!error||conflict||running;
    reopen.hidden=!conflict&&(!slow||ready||transient||temporary||!waiting||!!error);
    temp.hidden=!error||conflict||!api.canTemporary()||running;
    const note=error || (transient&&waiting?'答案暂存本页，退出或刷新会丢失。':
      quitting?'正在保存进度…':blocked&&entry.answers[index]?'正在保存并准备下一题…':
      delayed&&done<0?'正在准备后续题目…':temporary?'临时练习，关闭页面后进度可能丢失。':'');
    if(msg.textContent!==note)msg.textContent=note;
    status.hidden=!note;status.classList.toggle('failed',!!error);
    status.classList.toggle('busy',!error&&waiting&&!transient);
    for(const b of section.querySelectorAll('#choices button'))b.disabled=!!entry.answers[index]||quitting||conflict||leaving;
  }
  function guard(){
    const other=read();
    if(conflict||!api.current()||(!temporary&&other&&JSON.parse(other).token!==entry.token)){
      stale();throw Error('stale');
    }
  }
  async function flush(){
    if(running||conflict||error||leaving)return;
    running=true;update();
    let loaded=false;
    try{
      const merge=await api.ready();
      if(!merge)throw Error('materials');
      ready=true;
      loaded=true;
      guard();
      do{
        const snapshot=structuredClone(entry);
        const result=await merge(snapshot,items,guard);
        if(result.fresh)metric('setup_saved',info);
        if(done<0&&!resumed)metric('first_followup_ready',{...info,elapsed:elapsed()});
        for(const credit of result.credits)metric('answer',{...info,first:credit===1,credit});
        done=snapshot.answers.length;
        if(done===entry.answers.length){drop(entry);transient=false}
      }while(done<entry.answers.length);
      if(quitting||expired())finish();
    }catch{
      if(!conflict){
        if(loaded)metric('save_error');
        error=loaded?'进度未保存，请重试。':entry.answers.length?'加载失败，答案已暂存。':'后续题目加载失败。';
        if(transient)error='答案仅在本页，退出或刷新会丢失。';
        if(!api.current())stale();
      }
    }finally{running=false;update()}
  }

  function measure(){
    if(observed||document.hidden||leaving)return;
    const buttons=section.querySelectorAll('#choices button:enabled');
    if(!buttons.length)return;
    const v=window.visualViewport,t=v?.offsetTop||0,l=v?.offsetLeft||0;
    const n=[...buttons].filter(b=>{
      const r=b.getBoundingClientRect();
      return r.width>0&&r.height>0&&r.top>=t&&r.left>=l&&
        r.right<=l+(v?.width||innerWidth)+.5&&r.bottom<=t+(v?.height||innerHeight)+.5;
    }).length;
    const data={...info,fit:n===buttons.length?'all':n?'some':'none',elapsed:elapsed()};
    if(!measured){measured=true;metric('first_layout',data)}
    if(n){observed=true;metric('first_visible',data)}
  }
  let measured=false;
  function render(justAnswered=false){
    const q=items[index],choice=entry.answers[index]?.value;
    const top=el('div',null,'pair-top'),pos=el('span',(index+1)+' / '+goal);
    pos.id='progress';top.append(el('strong','今日学习 · 看句辨义'),pos,action('暂离',exit,'quit'));
    const progress=el('progress');progress.setAttribute('aria-label','今日进度');
    progress.max=goal;progress.value=entry.answers.length;
    const box=el('article'),prompt=el('h1','“'+q.term+'”在句中应理解为？');
    prompt.id='prompt';prompt.tabIndex=-1;
    const quote=el('div',null,'pair-quote'),line=el('p'),at=q.text.indexOf(q.term);
    line.append(q.text.slice(0,at),el('mark',q.term),q.text.slice(at+q.term.length));
    quote.append(el('span','《'+q.title+'》 · '+code(entry.profile)),line);
    const options=el('div');options.id='choices';
    for(const [j,value] of entry.orders[index].entries()){
      const b=el('button');b.type='button';b.dataset.value=value;
      b.append(el('b','ABC'[j]),el('span',q.labels[value]));
      if(choice&&(choice===value||q.answer===value)){
        b.className=q.answer===value?'right':'wrong';
        const result=el('strong',q.answer===value?'正确答案':'你的选择','answer-state');
        b.append(result);
      }
      b.onclick=()=>{
        if(expired())return checkDay();
        if(entry.answers[index]||!b.isConnected||conflict||quitting||leaving)return;
        try{guard()}catch{return}
        if(!index){measure();metric('first_tap',info)}
        entry.answers.push({value,at:Date.now()});
        transient=!temporary&&!put(entry);
        render(true);flush();
      };
      options.append(b);
    }
    box.append(prompt,quote,options);
    if(choice){
      const f=el('section');f.id='feedback';f.tabIndex=-1;f.setAttribute('role','status');
      const ok=q.answer===choice;
      if(justAnswered)box.classList.add('just-graded');
      const row=el('div',null,'grade-line');
      row.append(el('h2',ok?'正确':'错误','grade '+(ok?'pass':'miss')));
      if(!ok)row.append(el('span','正确答案：'+q.labels[q.answer],'answer-key'));
      f.append(row,el('p',q.reason));
      box.append(f,next);
    }
    section.replaceChildren(top,progress,box,status);
    update();
    if(!choice){window.scrollTo(0,0);prompt.focus({preventScroll:true})}
    else{
      $('#feedback').focus({preventScroll:true});
      const target=next.hidden?status:next;
      if(target.getBoundingClientRect().bottom>innerHeight-12)target.scrollIntoView({block:'nearest'});
    }
  }
  if(!resumed){metric('daily_click',info);metric('first_start',info)}
  render();
  if(!entry.answers.length)metric('ready',info);
  const schedule=()=>{if(!observed)requestAnimationFrame(measure)};
  for(const event of ['resize','scroll']){window.addEventListener(event,schedule);window.visualViewport?.addEventListener(event,schedule)}
  document.addEventListener('visibilitychange',()=>{
    if(!observed){
      if(document.hidden&&!hidden){hidden=true;metric('wait_hidden',{...info,elapsed:elapsed()})}
      if(!document.hidden&&hidden){hidden=false;metric('wait_return',{...info,elapsed:elapsed()})}
    }
    if(!document.hidden){checkDay();schedule()}
  });
  window.addEventListener('storage',e=>{
    if(e.key===draftKey && e.newValue && e.newValue!==JSON.stringify(entry))stale();
    if(!running&&!api.current())stale();
  });
  window.addEventListener('pagehide',()=>{
    if(!leaving&&!entry.answers.length)metric('first_leave',{...info,via:'pagehide'});
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  $('.logo').onclick=e=>{e.preventDefault();exit()};
  setTimeout(()=>{delayed=true;update()},900);
  schedule();flush();
}
