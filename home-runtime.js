// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=acb12389666d';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=c6f1d1094b4c';
export {ensureTask} from './recommendation.js?v=90038382260b';
export {startSimple} from './first-task.js?v=4260191c0a9b';
export {mergeOpening} from './opening-record.js?v=0f854e753c9f';
export {yesterday, reviewLine} from './revisit.js?v=73c512cbffad';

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
