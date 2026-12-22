// Start downloading the final entry alongside the stylesheets. Importing it
// never touches a student's progress. Activation waits for both the document
// and the account gate; only the winner of the two attempts may activate.
(()=>{
  const final=new URLSearchParams(location.search).get('view')==='final';
  const src='./final-start.bundle.js?v=cdc5a122575d';
  function request(){
    const start=performance.now();
    return new Promise(resolve=>{
      let done=false,count=0,errors=0,timer,limit;
      const settle=mod=>{
        if(done)return;
        done=true;clearTimeout(timer);clearTimeout(limit);
        resolve(mod);
      };
      function get(){
        if(done||count>=2)return;
        const n=++count;
        if(n===2)window.czStudy?.('startup_retry',{reason:'module',stage:'entry',elapsed:performance.now()-start});
        import(src+(n===1?'':'&retry='+Date.now())).then(mod=>{
          if(typeof mod.start!=='function')throw Error('invalid entry');
          settle(mod);
        }).catch(()=>{
          if(++errors===2)settle(null);
          else if(count===1){clearTimeout(timer);timer=setTimeout(get,250)}
        });
      }
      timer=setTimeout(get,4500);
      limit=setTimeout(()=>settle(null),16000);
      get();
    });
  }
  const early=final?request():null;
  const full=()=>{
    const tag=document.createElement('script');
    tag.id='quiz-entry';tag.type='module';
    tag.src='./quiz.bundle.js?v=c52d981559bf';
    document.head.append(tag);
  };
  if(!final){
    const link=document.createElement('link');
    link.rel='modulepreload';link.href='./quiz.bundle.js?v=c52d981559bf';
    document.head.append(link);
  }
  document.addEventListener('DOMContentLoaded',()=>{
    if(!final)return full();
    window.czSlot.study(async()=>{
      const mod=await early;
      if(!window.czSlot.current())return;
      try{
        if(mod){
          if(mod.start())return;
          // Complex or older archives use the original verified migration path.
          return full();
        }
      }catch{}
      window.czBooted?.();
      window.czStudy?.('startup_failed',{stage:'entry',reason:'module'});
      const panel=document.createElement('div'),retry=document.createElement('button');
      panel.className='notice';panel.setAttribute('role','alert');
      retry.type='button';retry.className='outline';retry.textContent='重新加载';
      retry.onclick=()=>{
        const url=new URL(location.href);
        url.searchParams.set('refresh',Date.now());
        location.replace(url.href);
      };
      const text=document.createElement('p');
      text.textContent='期末复习加载失败。';
      panel.append(text,retry);
      document.getElementById('stage').replaceChildren(panel);
    });
  },{once:true});
})();
