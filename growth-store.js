import {check, fresh, storageKey} from './quiz-core.js?v=2f13afd4f96b';
import {initial, localDay, validate} from './growth.js?v=90037748d9a3';

import {legacy, unknownVersion, upgrade} from './migration.js?v=32ea3c1b54b2';

export const key = (window.czSlot.space+"growth.v1");
const backup = key + '.backup', temp = key + '.temporary';
const stale = '其他页面已更新记录，请重新读取后继续。';
const lock = fn => navigator.locks ? navigator.locks.request(key, fn) : Promise.resolve().then(fn);
const unavailable = '未能保存。请检查浏览器存储空间，重新读取后再试。';
let db;
async function database() {
  if (!db) db = await new Promise((resolve,reject) => {
    const request = indexedDB.open(key,1);
    request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  return db;
}
async function snapshot(operation,id,value) {
  const data = await database();
  return new Promise((resolve,reject) => {
    const tx = data.transaction('snapshots',operation === 'get' ? 'readonly' : 'readwrite');
    const store = tx.objectStore('snapshots');
    const req = operation === 'put' ? store.put(value,id) : store[operation](id);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
function pointer(raw) {
  try { return JSON.parse(raw)?.snapshot; } catch { return null; }
}
const incompatible = '记录来自无法识别的版本，已停止写入';
async function future(raw,bank) {
  let head;
  try { head = JSON.parse(raw); } catch { return false; }
  if (unknownVersion(head,bank)) return true;
  if (typeof head?.snapshot !== 'string' || !head.snapshot) return false;
  // A compact header may conceal a different practice version. Do not
  // rotate an unreadable IndexedDB backup away while storage is blocked.
  try { return unknownVersion(await snapshot('get',head.snapshot),bank); }
  catch { return true; }
}
async function decode(raw,bank) {
  if (!raw) return {};
  try {
    const head = JSON.parse(raw);
    if (unknownVersion(head,bank)) return {unknown:true};
    if (head.snapshot !== undefined) check(typeof head.snapshot === 'string' && head.snapshot &&
      head.schema === 1 && head.version === 'growth-v1');
    const g = head.snapshot ? await snapshot('get',head.snapshot) : head;
    if (unknownVersion(g,bank)) return {unknown:true};
    check(g.revision === head.revision);
    return upgrade(g,bank);
  } catch { return {}; }
}

export class GrowthStore {
  constructor(bank) { this.bank = bank; }
  async open(retry = true) {
    this.data = this.recovery = null;
    this.repairUpgrade = false;
    this.temporary = false;
    this.issue = '';
    try {
      let temporary = null;
      try { temporary = sessionStorage.getItem(temp); } catch { /* localStorage may still work */ }
      if (temporary !== null) {
        this.temporary = true;
        const result = await decode(temporary,this.bank);
        if (result.unknown) { this.issue = incompatible; return; }
        this.data = result.data || initial(fresh(this.bank.version));
        if (result.changed) await this.save(this.data);
        return;
      }
      this.raw = localStorage.getItem(key);
      this.old = localStorage.getItem(backup);
      if (this.raw !== null || this.old !== null) {
        const result = await decode(this.raw,this.bank);
        if (result.unknown || await future(this.old,this.bank)) { this.issue = incompatible; return; }
        if (!result.data) {
          const copy = await decode(this.old,this.bank);
          this.issue = copy.unknown ? incompatible : '成长记录无法读取';
          this.recovery = copy.data;
          this.repairUpgrade = copy.changed;
          return;
        }
        this.data = result.data;
        if (result.changed) {
          try { await this.save(this.data); }
          catch (error) {
            this.issue = error.message;
            this.data = null;
            if (retry && this.changed()) return this.open(false);
          }
        }
        return;
      }
      this.source = [storageKey,storageKey+'.backup'].map(k => localStorage.getItem(k));
      const {value,backup: copy,unknown} = legacy(this.bank,localStorage);
      if (value) this.data = value;
      else {
        this.issue = unknown ? incompatible : '原自测记录损坏或版本不兼容';
        this.recovery = copy;
      }
    } catch { this.issue = '浏览器限制了本地存储'; }
  }
  useTemporary() {
    this.temporary = true;
    this.data = initial(fresh(this.bank.version));
    this.issue = '';
    this.memoryOnly = false;
    try { sessionStorage.setItem(temp,'1'); }
    catch { this.memoryOnly = true; }
  }
  changed() {
    if (this.temporary) return false;
    try {
      return localStorage.getItem(key) !== this.raw ||
        (this.raw === null && this.source && this.source.some((v,i) =>
          v !== localStorage.getItem(storageKey + (i ? '.backup' : ''))));
    } catch { return true; }
  }
  guard() {
    if (!window.czSlot.current() || this.changed() || localStorage.getItem(backup) !== this.old) throw Error(stale);
  }
  async recover() {
    await lock(() => {
      this.guard();
      check(this.recovery);
      if (this.recovery.profile) {
        localStorage.setItem(key,this.old);
        this.raw = this.old;
      }
      this.data = this.recovery;
      this.issue = '';
    });
    if (this.repairUpgrade) {
      try { await this.save(this.data); }
      catch (error) { this.issue = error.message; throw error; }
    }
  }
  async save(next) {
    if (this.busy || next.revision !== this.data.revision) throw Error(stale);
    this.busy = true;
    try {
      const updated = {...next,revision: next.revision + 1};
      validate(updated,this.bank);
      let raw = JSON.stringify(updated);
      if (this.temporary) {
        if (!this.memoryOnly) {
          try { sessionStorage.setItem(temp,raw); }
          catch (error) {
            // Only switch before navigation. Never report a saved quiz answer if storage failed.
            if (this.data.profile) throw error;
            this.memoryOnly = true;
            try { sessionStorage.removeItem(temp); } catch {}
          }
        }
      } else await lock(async () => {
        this.guard();
        // The generation pointer changes only after the entire large snapshot
        // has committed. Keep the immediately preceding generation recoverable.
        // Keep a pre-upgrade snapshot independent of rolling backups.
        if (this.raw && updated.migration?.to === this.bank.version && !this.snapshotChecked) {
          const header = JSON.parse(this.raw);
          const prior = header.snapshot ? await snapshot('get',header.snapshot) : header;
          if (prior?.practice?.version !== this.bank.version) {
            await snapshot('put','before-' + this.bank.version,prior);
          }
          this.snapshotChecked = true;
        }
        let id;
        if (raw.length > 850000) {
          id = crypto.randomUUID ? crypto.randomUUID() :
            Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
          const today = localDay();
          await snapshot('put',id,updated);
          raw = JSON.stringify({schema:1, version:updated.version, revision:updated.revision,
            snapshot:id, profile:updated.profile, today:updated.dailyTasks[today],
            totals:{answered:updated.practice.answered,correct:updated.practice.correct}});
        }
        const previous = this.raw || raw;
        try {
          this.guard();
          localStorage.setItem(backup,previous);
          try { localStorage.setItem(key,raw); }
          catch (err) {
            if (this.old === null) localStorage.removeItem(backup);
            else localStorage.setItem(backup,this.old);
            throw err;
          }
        } catch (err) {
          if (id) snapshot('delete',id).catch(()=>{});
          throw err;
        }
        const obsolete = pointer(this.old);
        this.old = previous;
        this.raw = raw;
        if (obsolete && obsolete !== pointer(previous)) snapshot('delete',obsolete).catch(()=>{});
      });
      this.data = updated;
      if(!this.temporary)window.czSlot.changed();
    } catch (e) { throw Error(e.message === stale ? stale : unavailable); }
    finally { this.busy = false; }
  }
}

export function localNotice(store) {
  if (store.memoryOnly) return '浏览器禁止存储。刷新或关闭页面后，临时进度会丢失。';
  return store.temporary ? '临时练习仅在此标签页保留。关闭标签页后进度会丢失。' :
    '学习进度保存在当前浏览器中。清理浏览器数据或更换设备后，进度不会自动同步。';
}
export function exitTemporary() {
  try { sessionStorage.removeItem(temp); } catch { /* Storage denied. */ }
  location.assign('./');
}
