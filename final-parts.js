// The build derives both halves from the same reviewed pool. No partial
// sessions: the first save already has every stable id and shuffled order.
import {seeds} from './final-seeds.js';

const pools=new Map();
export function termPool(code){
  if(!Object.hasOwn(seeds,code))return null;
  if(pools.has(code))return pools.get(code);
  const {plan,hash,url}=seeds[code];
  const item=(row,passage)=>{
    if(!Array.isArray(row))return row;
    const [id,count]=row;
    const q=count?{id,choices:Array(count).fill(null)}:{id,translate:true};
    if(passage)q.passage=passage;
    return q;
  };
  const pool={...plan};
  for(const group of ['lessons','pairs','cross'])pool[group]=plan[group].map(row=>item(row));
  pool.passages=plan.passages.map(([id,guide,rows])=>({id,guide,questions:rows.map(row=>item(row,id))}));
  const destinations=[...pool.lessons,...pool.pairs,...pool.cross,...pool.passages];
  let inflight,serial=0;
  const more=pool.more={ready:false,load};
  function install(rest){
    // Nothing visible is changed until the entire response has passed validation.
    for(const row of destinations){
      if(row.ask)continue;
      if(!Object.hasOwn(rest,row.id)||rest[row.id].id!==row.id)throw Error('version');
    }
    for(const row of destinations){
      if(row.ask)continue;
      const src=rest[row.id];
      // The exercise keeps references to passage questions as well as the passage.
      if(row.questions){
        row.questions.forEach((q,i)=>Object.assign(q,src.questions[i]));
        src.questions=row.questions;
      }
      Object.assign(row,src);
    }
    more.ready=true;
  }
  function metric(action,reason,attempt,start){
    window.czStudy?.(action,{stage:'materials',step:'quiz',file:'final',reason,attempt,
      elapsed:performance.now()-start});
  }
  async function read(attempt){
    const controller=new AbortController();
    let timer,reason='network';
    const run=async()=>{
      const response=await fetch(url,{mode:'same-origin',credentials:'omit',redirect:'error',
        cache:attempt===1?'force-cache':'reload',signal:controller.signal});
      if(!response.ok){reason='http';throw Error('http')}
      const bytes=await response.arrayBuffer();
      reason='crypto';
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      reason='integrity';
      if([...digest].map(n=>n.toString(16).padStart(2,'0')).join('')!==hash)throw Error('version');
      reason='parse';
      return JSON.parse(new TextDecoder().decode(bytes));
    };
    // A deadline also covers embedded browsers where abort does not settle fetch.
    try{
      return await Promise.race([run(),new Promise((_,reject)=>{
        timer=setTimeout(()=>{reason='timeout';reject(Error('timeout'));controller.abort()},attempt===1?6500:9000);
      })]);
    }catch{throw Error(reason)}
    finally{clearTimeout(timer)}
  }
  async function download(token){
    const start=performance.now();
    for(let attempt=1;attempt<=2;attempt++){
      try{
        const rest=await read(attempt);
        if(token!==serial)return more.ready;
        install(rest);
        if(attempt===2)metric('material_recovered',undefined,2,start);
        return true;
      }catch(err){
        if(token!==serial)return more.ready;
        if(attempt===2){metric('quiz_load_error',err.message,2,start);return false}
        metric('material_retry',err.message,1,start);
        await new Promise(r=>setTimeout(r,250));
        if(token!==serial)return more.ready;
      }
    }
  }
  function load(manual=false){
    if(more.ready)return Promise.resolve(true);
    if(inflight&&!manual)return inflight;
    const token=++serial;
    inflight=download(token).finally(()=>{if(token===serial)inflight=null});
    return inflight;
  }
  pools.set(code,pool);
  return pool;
}
