import * as life from './growth.js?v=842cbba34cc0';
import {remember,due} from './revisit.js?v=965ead876b08';

import {within} from './study-data.js?v=b7695c2d0783';
// Fetch only immutable model bytes in advance. The live switch still gates every new task.
let modelBytes;
export function warmRecommendations(){
  if(!modelBytes){
    const ctrl=new AbortController();
    const request=import('./recommendation-engine.js?v=590a43a1d59e').then(api=>api.fetchProjection(ctrl.signal));
    modelBytes=within(request,6500,()=>ctrl.abort());
    modelBytes.catch(()=>{});
  }
  return modelBytes;
}
async function settings(){
  const ctrl=new AbortController();
  const req=fetch('./recommendation-config.json',{credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl.signal}).then(r=>{if(!r.ok)throw Error();return r.json()});
  return within(req,3500,()=>ctrl.abort());
}

// Keep the original task and all its saved orders when changing settings or toggling the engine.
export async function ensureTask(g, bank, quiz, now = new Date()) {
  const date = life.localDay(now);
  if (g.dailyTasks[date]) return g.dailyTasks[date];
  if (g.profile.volume === '九年级下册') g.profile.learningScope = 'cumulative';
  const original = () => life.ensureTask(g, bank, quiz, now);
  if (g.cf3Interrupted) return original();

  try {
    const bytes=warmRecommendations();
    const config=await settings();
    if (config.recommendationEnabled !== true) return original();
    const raw=await within(bytes,1800);
    const api=await import('./recommendation-engine.js?v=590a43a1d59e');
    const model=await api.projection(bank,raw);
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    let candidate;
    const task = api.ensureWithSwitch(g, bank, quiz, now, life, config,
      () => {
        const shadow = api.createShadow(model, api.rules, g, bank, life, now, seed, 'D2', config.versions, due(g,date,bank));
        candidate = shadow.task;
        return shadow;
      });
    // A rejected candidate returns the original selector's task. Identify it without changing any scores.
    if (task === candidate) task.recommendationVersion = api.policy.version;
    return task;
  } catch {
    return original();
  }
}

// Daily totals are committed atomically with this answer. No extra API, answer text or identity.
function countStudy(g,task,id,ok,now,review){
  const key=new Date(+now+28800000).toISOString().slice(0,10);
  if(!g.studyDays||typeof g.studyDays!=='object'||Array.isArray(g.studyDays))g.studyDays={};
  const ledger=g.studyDays;
  const row=ledger[key];
  if(!row||!Number.isSafeInteger(row.first)||!Number.isSafeInteger(row.n)){
    ledger[key]={first:+now,n:0,review:0,fixed:0,revisit:0,matched:0};
  }
  const d=ledger[key];
  d.n++;
  if(review){d.review++;if(ok)d.fixed++}
  if(task?.revisitIds?.includes(id)&&task.questionIds.includes(id)&&!task.completedIds.includes(id)){
    d.revisit++;if(ok)d.matched++;
  }
}

export async function recordAttempt(g, id, correct, now, bank, review=false) {
  const task = g.dailyTasks[life.localDay(now)];
  const finished = task?.status === 'completed';
  if (typeof window !== "undefined" && window.czSlot?.active) countStudy(g,task,id,correct,now,review);
  life.recordAttempt(g, id, correct, now);
  if (bank && !finished && task?.status === 'completed') remember(g,task,bank);
  if (bank?.all.get(id)?.extra || g.cf3Interrupted || !g.dailyTasks[life.localDay(now)]?.recommendationVersion) return;
  try {
    const api = await import('./recommendation-engine.js?v=590a43a1d59e');
    api.appendAttempt(g, id, correct, now);
  } catch {
    g.cf3Interrupted = true;
  }
}
