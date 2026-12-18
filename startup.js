// Installed before the standalone quiz module, and at the start of the
// body on the two inline entries. Keep a single alert through recovery.
const start=performance.now();
let booted=false, banner, timer, retrying=false, fault, warning;
const quiz=document.querySelector('meta[name="application-version"]')!==null;
function report(name,reason){
  window.czStudy?.(name,{stage:'entry',reason,elapsed:performance.now()-start,
    background:document.hidden});
}
function show(){
  if(booted||document.hidden)return;
  if(!document.body){timer=setTimeout(show,300);return}
  const reason=fault||(document.readyState==='loading'?'document_wait':quiz?'module_wait':'timeout');
  if(banner){
    if(fault&&warning!==fault){
      warning=fault;
      banner.firstChild.textContent='页面加载未完成。';
      report('startup_failed',fault);
    }
    return;
  }
  warning=reason;
  banner=document.createElement('div');
  banner.id='resource-retry';
  banner.setAttribute('role','alert');
  banner.style.cssText='padding:18px 12px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px;font-size:17px;color:#203b4b;background:#fffefa';
  const button=document.createElement('button');
  button.type='button';
  button.textContent='重新加载';
  button.style.cssText='background:#226660;color:white;min-height:44px;border:0;border-radius:8px;padding:0 18px;font:inherit';
  button.onclick=()=>{
    if(button.disabled)return;
    button.disabled=true;
    const url=new URL(location.href);
    url.searchParams.set('refresh',Date.now());
    location.replace(url.href);
  };
  banner.append(fault?'页面加载未完成。':'页面仍在加载。',button);
  document.body.prepend(banner);
  report('startup_error',reason);
}
function visible(){
  if(!document.hidden&&(fault||performance.now()-start>=6500))show();
}
function onError(event){
  const script=event.target;
  if(booted||!(script===window||script?.type==='module'))return;
  // Only a resource load error on the entry script permits a second
  // evaluation. A timer or an exception in running code must never do so.
  if(quiz&&script?.id==='quiz-entry'&&!retrying){
    retrying=true;
    report('startup_retry','module');
    const retry=()=>{
      if(booted||fault)return;
      const copy=document.createElement('script');
      copy.type='module';
      copy.src=script.src+'&retry=1';
      document.head.append(copy);
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',retry,{once:true});
    else retry();
    return;
  }
  fault=script===window?'script':navigator.onLine===false?'offline':'module';
  clearTimeout(timer);
  timer=setTimeout(show,0);
}
window.czBooted=()=>{
  if(booted)return;
  booted=true;
  clearTimeout(timer);
  window.removeEventListener('error',onError,true);
  document.removeEventListener('visibilitychange',visible);
  if(banner)banner.remove();
  if(warning||retrying)report('startup_recovered',warning||'module');
};
timer=setTimeout(show,6500);
document.addEventListener('visibilitychange',visible);
window.addEventListener('error',onError,true);
