// Same transport for the HTML prefetch and the verified loader's network fallback.
// Let active exercise downloads finish, but bound both stalls and total time.
export async function fetchMaterial(name, retry=false,version='',controller=new AbortController()) {
  const quiz=name==='quiz'||name==='study/core', idle=retry?7000:9000;
  const progress=quiz || ['index','textbook-index','training','practice-121'].includes(name);
  let timer, deadline, phase='headers', last=performance.now();
  const abort=kind=>{
    if(controller.signal.aborted)return;
    deadline=kind;
    controller.abort();
  };
  const reset=ms=>{
    clearTimeout(timer);
    timer=setTimeout(()=>abort(progress?'idle':'fixed'),ms);
  };
  const limit=progress ? setTimeout(()=>abort('total'),retry?20000:30000) : undefined;
  // The first request can queue behind the page and module downloads.
  reset(quiz && !retry?12000:idle);
  try {
    const response=await fetch('data/'+name+'.json'+(version?'?v='+version:''),{
      mode:'same-origin',credentials:'omit',redirect:'error',
      cache:retry?'reload':'force-cache',signal:controller.signal,
      priority:quiz?'high':'auto'
    });
    if(!response.ok){
      controller.abort();
      return {reason:'http',phase:'headers',gap:performance.now()-last};
    }
    last=performance.now();
    if(!progress || typeof response.body?.getReader!=='function'){
      // Some embedded engines buffer the response and expose no progress events.
      phase='buffer';
      if(progress)clearTimeout(timer);
      return {bytes:await response.arrayBuffer()};
    }
    phase='first';
    const reader=response.body.getReader();
    const chunks=[];
    let size=0;
    reset(idle);
    try {
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        if(!value.byteLength)continue;
        phase='body';
        last=performance.now();
        reset(idle);
        chunks.push(value);
        size+=value.byteLength;
      }
    } finally {
      reader.releaseLock();
    }
    const buffer=new Uint8Array(size);
    let offset=0;
    for(const chunk of chunks){
      buffer.set(chunk,offset);
      offset+=chunk.byteLength;
    }
    return {bytes:buffer.buffer};
  } catch(error) {
    return {reason:deadline || error?.name==='TimeoutError'?'timeout':'network',
      phase,deadline,gap:performance.now()-last};
  } finally {
    clearTimeout(timer);
    clearTimeout(limit);
  }
}

// Start the largest file while the home runtime downloads, even on first use.
export function prefetch(hashes) {
  let names=Object.keys(hashes);
  if(!location.pathname.endsWith('quiz.html')){
    try {
      const key=(window.czSlot.space+"growth.v1"),old=(window.czSlot.space+"quiz.v3");
      if([key,key+'.backup',old,old+'.backup'].every(k=>localStorage.getItem(k)===null)
        && sessionStorage.getItem(key+'.temporary')===null)names=['quiz'];
    }catch{names=['quiz']}
  }
  async function prime(name) {
    const bytes=await window.czResources.read('data/'+name+'.json',hashes[name]);
    return bytes?{bytes,local:true}:fetchMaterial(name);
  }
  window.homeMaterials=new Map(names.map(name=>[name,prime(name)]));
}
