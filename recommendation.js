import * as life from './growth.js?v=140';

// Keep the original task and all its saved orders when changing settings or toggling the engine.
export async function ensureTask(g, bank, quiz, now = new Date()) {
  const date = life.localDay(now);
  if (g.dailyTasks[date]) return g.dailyTasks[date];
  if (g.profile.volume === '九年级下册') g.profile.learningScope = 'cumulative';
  const original = () => life.ensureTask(g, bank, quiz, now);
  if (g.profile.dailyTarget !== 10 || g.cf3Interrupted) return original();

  try {
    const response = await fetch('./recommendation-config.json', {
      credentials:'omit', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(3500)
    });
    if (!response.ok) throw Error('无法读取推荐设置');
    const config = await response.json();
    if (config.recommendationEnabled !== true) return original();
    const api = await import('./recommendation-engine.js?v=140');
    // Count from the first successful D2 task, even when the profile is edited later.
    const start = g.cf3StartedAt ?? +now;
    const elapsed = api.ordinal(now) - api.ordinal(start);
    if (!Number.isSafeInteger(start) || elapsed < 0 || elapsed >= 14) return original();
    const model = await api.projection(bank);
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    let candidate;
    const task = api.ensureWithSwitch(g, bank, quiz, now, life, config,
      () => {
        const shadow = api.createShadow(model, api.rules, g, bank, life, now, seed, 'D2', config.versions);
        candidate = shadow.task;
        return shadow;
      });
    // A rejected candidate returns the original selector's task. Identify it without changing any scores.
    if (task === candidate) {
      task.recommendationVersion = api.policy.version;
      g.cf3StartedAt = start;
    }
    return task;
  } catch {
    return original();
  }
}

export async function recordAttempt(g, id, correct, now) {
  life.recordAttempt(g, id, correct, now);
  if (g.cf3Interrupted || !g.dailyTasks[life.localDay(now)]?.recommendationVersion) return;
  try {
    const api = await import('./recommendation-engine.js?v=140');
    api.appendAttempt(g, id, correct, now);
  } catch {
    g.cf3Interrupted = true;
  }
}
