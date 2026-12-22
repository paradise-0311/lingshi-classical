// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, loadFailure, reviewable} from './growth.js?v=842cbba34cc0';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=697ac2c16129';
export {ensureTask,warmRecommendations} from './recommendation.js?v=4db6959f3e7e';
export {startSimple} from './first-task.js?v=a5637c6634b3';
export {mergeOpening} from './opening-record.js?v=e8be61940286';
export {initial} from './growth.js?v=842cbba34cc0';
export {fresh} from './quiz-core.js?v=f91f5f651ca6';
export {upgrade} from './migration.js?v=3ff9026f6bdd';
export {yesterday, reviewLine} from './revisit.js?v=965ead876b08';

// A cached old HTML shell can still reference this URL as its main script.
// Move that shell to the current entry, retaining the route and all local data.
if (document.querySelector('script[type="module"][src^="home.bundle.js"]')) {
  const target=new URL(location.href);
  if(target.searchParams.get('v')!=='192'){
    target.searchParams.set('v','192');
    location.replace(target.href);
  } else {
    document.getElementById('startup').textContent='页面加载未完成，请刷新。';
  }
}
