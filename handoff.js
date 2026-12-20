// Return to one completed activity in this tab. No address, credentials or
// user-provided text is passed to navigation or to analytics.
const slot=window.czSlot;
const source='lingshi.classical.', mark='cz.finish.v1.', ttl=30*60*1000;
const kinds=['daily','practice','review','final','exam'];
// Keep recording eligible results and retries if an individual entry is off.
const enabled={daily:true,practice:true,review:true,final:true,exam:true};
let restored;
const date=()=>new Date().toDateString();
function get(k){try{return JSON.parse(sessionStorage.getItem(mark+k))}catch{return null}}
function put(k,v){
  try{
    if(v==null)sessionStorage.removeItem(mark+k);
    else sessionStorage.setItem(mark+k,JSON.stringify(v));
    return true;
  }catch{return false}
}
function version(prefix){
  const name=prefix+'growth.v1';
  if(sessionStorage.getItem(name+'.temporary')||localStorage.getItem(prefix+'opening.1'))return null;
  const head=JSON.parse(localStorage.getItem(name));
  if(!head?.profile?.createdAt||!Number.isInteger(head.revision))return null;
  return head;
}
const finalName=(code,id)=>(code==='七上'?'seven.v1':'finals.v2.'+code)+'.'+id;
// A local change detector for the current result only, never a student ID.
function stamp(value){
  let n=0;
  for(let i=0;i<value.length;i++)n=(Math.imul(31,n)+value.charCodeAt(i))|0;
  return value.length+'.'+n;
}
function matches(f,prefix){
  try{
    const h=version(prefix);
    if(h?.profile?.createdAt!==f.created||h.revision!==f.rev)return false;
    if(f.kind==='final'||f.kind==='exam'){
      if(!/^(?:累计)?(?:[七八九][上下]|中考)$/.test(f.code))return false;
      const raw=localStorage.getItem(prefix+finalName(f.code,f.created));
      if(!raw||stamp(raw)!==f.round)return false;
      const d=JSON.parse(raw);
      if(!d.runs[d.active]?.done)return false;
    }
    return true;
  }catch{return false}
}
function valid(f){
  return f&&kinds.includes(f.kind)&&f.date===date()&&f.at<=Date.now()&&Date.now()-f.at<ttl;
}
export function metric(f,event,group='guest'){
  if(!f||!kinds.includes(f.kind))return;
  const seen=get('seen')||{};
  const events=seen[f.key]||[];
  if(!Array.isArray(events)||events.includes(event))return;
  seen[f.key]=events.concat(event);
  while(Object.keys(seen).length>64)delete seen[Object.keys(seen)[0]];
  put('seen',seen);
  try{
    if(window.czFinishMetric)window.czFinishMetric(event,f.kind,group);
    else (window.czFinishQueue??=[]).push([event,f.kind,group]);
  }catch{}
}
export function entry(actions,info,retry){
  try{
    if(slot.active){
      if(restored&&retry&&restored.kind===info.kind){
        const original=restored;
        retry.addEventListener('click',()=>metric(original,'retry'),{once:true});
      }
      restored=null;
      const sync=document.createElement('a');
      sync.href='./account.html';sync.className='link result-sync';
      sync.textContent=slot.syncLabel||'待同步';
      sync.hidden=!localStorage.getItem(slot.space+'pending');
      actions.append(sync);return;
    }
    if(slot.unfinished||!slot.current()||!info.created||!kinds.includes(info.kind))return;
    const h=version(source);
    if(!h||info.rev!=null&&info.rev!==h.revision)return;
    const f={...info,rev:h.revision,at:Date.now(),date:date()};
    if(f.code){
      const raw=localStorage.getItem(source+finalName(f.code,f.created));
      if(!raw||info.raw!==raw)return;
      f.round=stamp(raw);delete f.raw;
    }
    if(!matches(f,source)||!put('test',1))return;
    put('test',null);
    f.key=[f.kind,f.created,f.code||'',f.round||f.completed||f.rev].join('/');
    metric(f,'eligible');
    if(retry){
      metric(f,'missed');
      retry.addEventListener('click',()=>metric(f,'retry'),{once:true});
    }
    if(!enabled[f.kind])return;
    const b=document.createElement('button');
    b.type='button';b.className='link save-progress';b.textContent='登录保存进度';
    b.onclick=()=>{
      if(!slot.current()||localStorage.getItem(slot.transition)||!matches(f,source)||f.date!==date()||
         !put('flow',{...f,at:Date.now()})){
        b.textContent='记录已变化，请刷新后重试';b.disabled=true;return;
      }
      metric(f,'shown');metric(f,'click');
      window.addEventListener('pageshow',e=>{
        if(e.persisted&&slot.current()){
          if(localStorage.getItem(slot.transition))location.replace('./account.html?cancel=1');
          else put('flow',null);
        }
      },{once:true});
      location.assign('./account.html?from=finish');
    };
    actions.append(b);
    if(window.IntersectionObserver){
      const observer=new IntersectionObserver(entries=>{
        if(entries.some(e=>e.isIntersecting)){metric(f,'shown');observer.disconnect()}
        else if(!b.isConnected)observer.disconnect();
      });
      observer.observe(b);
    }else metric(f,'shown');
  }catch{/* An optional entry must never block the learning controls. */}
}
export function incoming(){
  if(slot.active)return null;
  const f=get('flow');
  const params=new URLSearchParams(location.search);
  if(!f||!(params.get('from')==='finish'||params.has('cancel')&&slot.unfinished))return null;
  if(!valid(f)||!matches(f,source)){put('flow',null);return null}
  return f;
}
export function leaveFlow(f,mode='home',group='guest'){
  put('flow',null);
  let dest='./';
  if(mode==='import'||mode==='cancel'){
    const imported=mode==='import';
    if(imported&&f)dest='./quiz.html?view=history';
    const record=JSON.parse(localStorage.getItem(slot.key));
    const prefix=record?.space||source;
    if(imported&&record&&f){
      put('pending',{key:f.key,kind:f.kind,at:Date.now(),prefix,group});
    }
    if(f&&valid(f)&&imported===!!record&&matches(f,prefix)&&put('back',{...f,prefix})){
      const view=f.kind==='daily'?'daily':f.code?'final':f.standalone?'review':'practice';
      dest='./quiz.html?view='+view+'&result=1';
    }else if(f&&!imported)dest=f.code?'./quiz.html?view=final&menu=home':f.kind==='daily'?'./':'./quiz.html?view=practice';
  }
  location.replace(dest);
}
export function takeResult(){
  const u=new URL(location.href);
  if(!u.searchParams.has('result'))return;
  u.searchParams.delete('result');history.replaceState(history.state,'',u);
  const f=get('back');put('back',null);
  restored=valid(f)&&f.prefix===slot.space&&matches(f,slot.space)?f:null;
  return restored;
}
export function saved(){
  const f=get('pending');
  if(!f||!slot.active||!slot.current()||slot.space!==f.prefix)return;
  put('pending',null);
  metric(f,Date.now()-f.at<ttl?'synced':'late',f.group);
}
