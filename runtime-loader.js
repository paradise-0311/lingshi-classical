// Start one download while the rest of the homepage streams in. Any caller
// joins the same pair of attempts. A slow first response can still win.
const src='./home.bundle.js?v=4addb90d1aaa';
let request, serial=0, leaving=false, cached;
window.addEventListener('pagehide',()=>{leaving=true});
window.addEventListener('pageshow',()=>{leaving=false});
// Use the identical build as a classic script on a different path. A failed
// entry in the browser's module map cannot poison this attempt. The script
// hands its exports to its own element and never starts the application.
function rescue(id,success,failure){
  const tag=document.createElement('script');
  tag.async=true;
  tag.integrity='sha256-7ZkVEwHq11d26V6nNcMFxCUeO/LMqtwGJ41Ux5mn/Ss=';
  tag.src='./home-recovery.js?v=ed99151301ea'+(id>1?'&retry='+id:'');
  tag.onload=()=>{const mod=tag.czExports;tag.remove();success(mod)};
  tag.onerror=()=>{tag.remove();failure('fallback')};
  document.head.append(tag);
}
function load(){
  if(cached)return Promise.resolve(cached);
  const start=performance.now();
  return new Promise((resolve,reject)=>{
    let settled=false,attempts=0,failed=0,retryTimer,slowTimer,deadline;
    const record=(name,attempt,reason)=>{
      if(!leaving)window.czStudy?.(name,{stage:'runtime',attempt,reason,elapsed:performance.now()-start});
    };
    function settle(mod,attempt,reason){
      if(settled)return;
      settled=true;
      clearTimeout(retryTimer);clearTimeout(slowTimer);clearTimeout(deadline);
      if(mod){
        record('runtime_ready',attempt);
        resolve(mod);
      }else{
        record('runtime_error',attempt,navigator.onLine===false?'offline':reason);
        reject(Error('学习工具加载未完成，请重新加载。'));
      }
    }
    function retry(reason){
      if(settled||attempts>1)return;
      clearTimeout(retryTimer);
      record('runtime_retry',2,reason);
      fetchModule();
    }
    function fetchModule(){
      const attempt=++attempts, id=serial++;
      const failure=reason=>{
        if(settled)return;
        failed++;
        if(attempts===1){
          clearTimeout(retryTimer);
          retryTimer=setTimeout(()=>retry(reason),250);
        }else if(failed===2)settle(null,2,reason);
      };
      const success=mod=>{
        if(!mod||typeof mod.mergeOpening!=='function'||typeof mod.loadBank!=='function')return failure('version');
        // A later manual retry can still use a valid module received after
        // the hard limit. Never boot or commit progress from a stale attempt.
        cached??=mod;
        settle(cached,attempt);
      };
      if(attempt===2)return rescue(id,success,failure);
      import(id?src+'&retry='+id:src).then(success,err=>failure(err instanceof SyntaxError?'syntax':'module'));
    }
    retryTimer=setTimeout(()=>retry('timeout'),6000);
    slowTimer=setTimeout(()=>record('runtime_slow',attempts,'timeout'),14000);
    deadline=setTimeout(()=>settle(null,attempts,'timeout'),24000);
    fetchModule();
  });
}
// Retain even an early failure until the home has joined it. Only a new
// request after observation of the failure may start another pair of attempts.
if(!/^#(?:catalog$|word\/|search$)/.test(location.hash)){request=load();request.catch(()=>{})}
window.czRuntime=()=>{
  const current=request??=load();
  return current.catch(err=>{
    if(request===current)request=null;
    throw err;
  });
};
