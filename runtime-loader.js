// Start one download while the rest of the homepage streams in. Any caller
// joins the same pair of attempts. A slow first response can still win.
const src='./home.bundle.js?v=024a1e017045';
let request, serial=0, leaving=false;
window.addEventListener('pagehide',()=>{leaving=true});
window.addEventListener('pageshow',()=>{leaving=false});
function load(){
  const start=performance.now();
  return new Promise((resolve,reject)=>{
    let settled=false,attempts=0,failed=0,retryTimer,deadline;
    const record=(name,attempt,reason)=>{
      if(!leaving)window.czStudy?.(name,{stage:'runtime',attempt,reason,elapsed:performance.now()-start});
    };
    function settle(mod,attempt,reason){
      if(settled)return;
      settled=true;
      clearTimeout(retryTimer);clearTimeout(deadline);
      if(mod){
        record('runtime_ready',attempt);
        resolve(mod);
      }else{
        record('runtime_error',attempt,reason);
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
      import(id?src+'&retry='+id:src).then(mod=>{
        if(typeof mod.mergeOpening!=='function'||typeof mod.loadBank!=='function')return failure('version');
        settle(mod,attempt);
      },()=>failure('module'));
    }
    retryTimer=setTimeout(()=>retry('timeout'),6000);
    deadline=setTimeout(()=>settle(null,attempts,'timeout'),14000);
    fetchModule();
  });
}
// Retain even an early failure until the home has joined it. Only a new
// request after observation of the failure may start another pair of attempts.
request=load();
request.catch(()=>{});
window.czRuntime=()=>{
  const current=request??=load();
  return current.catch(err=>{
    if(request===current)request=null;
    throw err;
  });
};
