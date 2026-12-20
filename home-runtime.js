// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=a941a3ebb76d';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=516ba54c4b8a';
export {ensureTask} from './recommendation.js?v=8f860c58af57';
export {startSimple} from './first-task.js?v=739cfe1af74d';
export {mergeOpening} from './opening-record.js?v=ef6b1c784e74';
export {yesterday, reviewLine} from './revisit.js?v=7418748caabc';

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
