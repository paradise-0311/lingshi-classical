import * as life from './growth.js?v=132';
const fallback=false;
export async function ensureTask(g,bank,quiz,now=new Date()){
 const today=life.localDay(now);
 if(g.dailyTasks[today])return g.dailyTasks[today];
 if(g.profile.volume==='九年级下册')g.profile.learningScope='cumulative';
 let error=null,task;
 const opt=g.profile.recommendationEnabled??fallback;
 if(opt&&g.profile.dailyTarget===10&&!g.profile.evidenceInterrupted){
  try{
   const r=await fetch('./pilot-config.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(3500)});
   if(!r.ok)throw Error('开关不可用');
   const config=await r.json();
   if(config.recommendationEnabled===true){
    const api=await import('./pilot-engine.js');
    const days=api.ordinal(now)-api.ordinal(g.profile.enrolledAt);
    if(days>=0&&days<14){
     const model=await api.projection(bank);
     const seed=crypto.getRandomValues(new Uint32Array(1))[0];
     task=api.ensureWithSwitch(g,bank,quiz,now,life,config,
      ()=>api.createShadow(model,api.rules,g,bank,life,now,seed,'D2',config.versions),
      Math.random,()=>{error='已自动改用原抽题'});
     if(!error)task.pilotVersion=api.policy.version;
    }
   }
  }catch{error='已自动改用原抽题'}
 }
 if(!task)task=life.ensureTask(g,bank,quiz,now);
 if(error)task.pilotFallback=true;
 return task;
}
export async function recordAttempt(g,id,correct,now){
 life.recordAttempt(g,id,correct,now);
 if(!g.profile.recommendationEnabled||!g.dailyTasks[life.localDay(now)]?.pilotVersion)return;
 try{
  const api=await import('./pilot-engine.js');
  api.appendAttempt(g,id,correct,now);
 }catch{g.profile.evidenceInterrupted=true}
}
