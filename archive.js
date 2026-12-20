const {key,active,space,current}=window.czSlot;
const local=window.czSlot.unavailable?null:window.localStorage;
const growth='growth.v1';
const finalKey=/^(?:finals\.v2\.(?:累计)?(?:[七八九][上下]|中考)|seven\.v1|final\.scope\.v2)\.\d+$/;
const pending=()=>local.getItem(space+'pending');
const revision=()=>Number(local.getItem(space+'remote')||0);
const ensure=condition=>{if(!condition)throw Error('bad_archive')};
export const errorText=e=>({
 conflict:'另一个设备已保存新进度。本机记录已保留，请先处理冲突。',
 session:'请使用原账号登录。',
 offline:'暂时无法核对账号，请检查网络。',
 not_enrolled:'账号未启用，请联系管理员。',
 nickname:'昵称未保存，请检查连接后重试。',
 bad_archive:'档案不完整或版本不兼容，原记录已保留。',
 stale:'页面已切换账号，请刷新。',
 too_large:'学习记录超出同步容量，进度仍在本机，请联系管理员。',
 draft:'首题还在本机，请返回首页完成保存。',
 pending:'进度尚未同步，请联网后重试。',
 empty:'还没有可以导入的学习记录。'
}[e?.message]||'同步未完成，记录已保留。请检查网络后重试。');
export const lock=fn=>navigator.locks?navigator.locks.request('cz-account-sync',fn):fn();
export const assertCurrent=()=>{if(!current())throw Error('stale')};
function snapshot(name,id,value){
  return new Promise((ok,fail)=>{
    const r=indexedDB.open(name,1);
    r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');
    r.onerror=()=>fail(r.error);
    r.onsuccess=()=>{
      const db=r.result, tx=db.transaction('snapshots',value?'readwrite':'readonly'), store=tx.objectStore('snapshots');
      const req=value?store.put(value,id):store.get(id);
      tx.oncomplete=()=>{db.close();ok(req.result)};
      tx.onabort=()=>{db.close();fail(tx.error)};
    };
  });
}
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
export const hasDraft=()=>!!local.getItem(space+'opening.1');
export async function backup(){
  assertCurrent();
  const raw=local.getItem(space+'opening.1');
  const pack=await capture();
  if(!raw&&!pack)throw Error('empty');
  const result=pack||{format:'cz-draft-v1'};
  if(raw)result.opening=JSON.parse(raw);
  assertCurrent();
  if(raw!==local.getItem(space+'opening.1'))throw Error('pending');
  return result;
}
// A suspended slot is only attached after the service verifies the same student.
const held=uid=>'cz.suspended.'+uid;
export function suspend(){
  assertCurrent();
  local.setItem(held(active.owner),active.space);
  local.removeItem(key);
}
export function resume(student){
  assertCurrent();
  const name=held(student.owner_id),prefix=local.getItem(name);
  if(!prefix||!/^cz\.[a-f0-9]{32}\.$/.test(prefix))return false;
  local.setItem(key,JSON.stringify({no:student.study_no,owner:student.owner_id,space:prefix}));
  local.removeItem(name);return true;
}
export async function capture(prefix=space) {
  const name=prefix+growth,raw=local.getItem(name);
  if(!raw)return null;
  const head=JSON.parse(raw);
  const g=head.snapshot?await snapshot(name,head.snapshot):head;
  ensure(g?.revision===head.revision&&g.version==='growth-v1'&&g.profile&&g.dailyTasks&&g.practice);
  const finals={};
  for(const k of Object.keys(local)){
    if(!k.startsWith(prefix))continue;
    const suffix=k.slice(prefix.length);
    if(finalKey.test(suffix)&&suffix.endsWith('.'+g.profile.createdAt))finals[suffix]=local.getItem(k);
  }
  ensure(raw===local.getItem(name));
  return {format:'cz1',growth:g,finals};
}
async function validatePack(payload){
  ensure(payload?.format==='cz1'&&payload.growth?.profile&&payload.finals&&typeof payload.finals==='object');
  const [{loadBank},{upgrade}]=await Promise.all([import('./growth.js'),import('./migration.js')]);
  const {bank}=await loadBank();
  try{
    const u=upgrade(payload.growth,bank);
    payload.growth=u.data;
    for(const [k,v]of Object.entries(payload.finals)){
      ensure(finalKey.test(k)&&k.endsWith('.'+u.data.profile.createdAt)&&typeof v==='string');
      if(k.startsWith('final.scope.'))ensure(/^(累计)?([七八九][上下]|中考)$/.test(v));
      else ensure(JSON.parse(v)?.runs);
    }
  }catch{throw Error('bad_archive')}
}
export function forget(prefix) {
  if(!/^cz\.[a-f0-9]{32}\.$/.test(prefix))return;
  for(const store of [local,sessionStorage]){
    for(const k of Object.keys(store))if(k.startsWith(prefix))store.removeItem(k);
  }
  try{indexedDB.deleteDatabase(prefix+growth)}catch{}
}
export async function activate(student,row,imported=null){
  assertCurrent();
  const pack=row?.payload||imported;
  const prefix='cz.'+token()+'.',name=prefix+growth;
  const wasPending=pending();
  try{
    if(pack){
      await validatePack(pack);
      const g=pack.growth;
      let raw=JSON.stringify(g);
      if(raw.length>850000){
        const id=token();
        await snapshot(name,id,g);
        raw=JSON.stringify({schema:1,version:g.version,revision:g.revision,snapshot:id,profile:g.profile,totals:{answered:g.practice.answered,correct:g.practice.correct}});
      }
      for(const [k,v] of Object.entries(pack.finals))local.setItem(prefix+k,v);
      local.setItem(name,raw);
      local.setItem(name+'.backup',raw);
    }
    local.setItem(prefix+'remote',String(row?.revision||0));
    if(imported)local.setItem(prefix+'pending',token());
    assertCurrent();
    if(active&&hasDraft())throw Error('draft');
    if(pending()!==wasPending)throw Error('pending');
    local.setItem(key,JSON.stringify({no:student.study_no,owner:student.owner_id,space:prefix}));
  }catch(e){forget(prefix);throw e}
  if(active)forget(space);
}
export async function connected(verify=true){
  const api=await window.czSlot.loadCloud().catch(()=>{throw Error('module')});
  assertCurrent();
  if(!active||await api.user()!==active.owner)throw Error('session');
  // Writes already enforce active enrollment and owner_id via PostgreSQL RLS.
  if(!verify)return {api};
  const student=await api.roster();
  if(student.owner_id!==active.owner)throw Error('session');
  return {api,student};
}
export const hasPending=()=>!!pending();
// Only reconcile a lost acknowledgement when the service has the exact saved bytes
// (ignoring JSON object key order), the expected next revision and the same owner.
async function fingerprint(payload){
  const data=JSON.stringify(payload,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const sum=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function sync({pull=false,connection=null,background=false}={}){
  if(!active)return;
  return lock(async()=>{
    assertCurrent();
    const {api,student}=connection||await connected(pull);
    if(connection&&(student?.owner_id!==active.owner||await api.user()!==active.owner))throw Error('session');
    assertCurrent();
    if(hasDraft())throw Error('draft');
    let dirty=pending(),rev=revision();
    if(!dirty&&pull){
      const head=await api.read('revision');
      if((head?.revision||0)<rev)throw Error('conflict');
      if((head?.revision||0)>rev){
        const row=await api.read();
        if(!row||pending())throw Error('conflict');
        await activate(student,row);
        location.reload();return;
      }
    }
    while(dirty){
      if(hasDraft())throw Error('draft');
      const payload=await capture();
      if(!payload)throw Error('bad_archive');
      if(new Blob([JSON.stringify(payload)]).size>3800000)throw Error('too_large');
      assertCurrent();
      if(await api.user()!==active.owner)throw Error('session');
      const receipt=space+'sending';
      let row;
      // A previous response may have been lost while the user kept answering.
      const prior=JSON.parse(local.getItem(receipt)||'null');
      if(prior?.rev===rev){
        const latest=await api.read('revision');
        if(latest?.revision===rev+1){
          const saved=await api.read();
          if(saved?.revision!==rev+1||await fingerprint(saved.payload)!==prior.sum)throw Error('conflict');
          assertCurrent();
          local.setItem(space+'remote',String(++rev));
          local.removeItem(receipt);
          if(pending()===prior.dirty)local.removeItem(space+'pending');
          dirty=pending();
          if(!dirty)break;
          continue;
        }
        if((latest?.revision||0)!==rev)throw Error('conflict');
      }
      const sum=await fingerprint(payload);
      assertCurrent();
      if(await api.user()!==active.owner)throw Error('session');
      assertCurrent();
      local.setItem(receipt,JSON.stringify({dirty,rev,sum}));
      try{row=await api.save(payload,rev)}
      catch(e){if(e.message==='conflict')local.removeItem(receipt);throw e}
      local.removeItem(receipt);
      assertCurrent();
      local.setItem(space+'remote',String(rev=row.revision));
      if(pending()===dirty)local.removeItem(space+'pending');
      dirty=pending();
      if(background)break;
    }
    if(hasDraft())throw Error('draft');
    return student;
  });
}
