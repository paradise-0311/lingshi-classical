// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=9256cb80211b';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=d449ce7fe49b';
export {ensureTask} from './recommendation.js?v=c86263861156';
export {startSimple} from './first-task.js?v=001d91ffa608';
export {mergeOpening} from './opening-record.js?v=2f41bfbb6718';
export {yesterday, reviewLine} from './revisit.js?v=c3f4349f1c17';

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
