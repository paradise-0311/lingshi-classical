// Same transport for the HTML prefetch and the verified loader's network fallback.
// A slow but active quiz transfer should not restart from zero at the idle deadline.
export async function fetchMaterial(name, retry=false) {
  const quiz=name==='quiz', idle=retry?7000:9000;
  const controller=new AbortController();
  const abort=()=>controller.abort();
  let timer;
  const reset=ms=>{
    clearTimeout(timer);
    timer=setTimeout(abort,ms);
  };
  const limit=quiz ? setTimeout(abort,retry?20000:30000) : undefined;
  // The first request can queue behind the page and module downloads.
  reset(quiz && !retry?12000:idle);
  try {
    const response=await fetch('data/'+name+'.json',{
      mode:'same-origin',credentials:'omit',redirect:'error',
      cache:retry?'reload':'force-cache',signal:controller.signal,
      priority:quiz?'high':'auto'
    });
    if(!response.ok){
      abort();
      return {reason:'http'};
    }
    if(!quiz || !response.body?.getReader){
      // Some embedded engines buffer the response and expose no progress events.
      if(quiz)clearTimeout(timer);
      return {bytes:await response.arrayBuffer()};
    }
    const reader=response.body.getReader();
    const chunks=[];
    let size=0;
    reset(idle);
    try {
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        if(!value.byteLength)continue;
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
    return {reason:controller.signal.aborted || error?.name==='TimeoutError'?'timeout':'network'};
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
      const key='lingshi.classical.growth.v1',old='lingshi.classical.quiz.v3';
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
