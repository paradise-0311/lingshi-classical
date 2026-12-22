// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=e21a8df1f98d';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=bb553005a43b';
export {ensureTask} from './recommendation.js?v=72ac7b796073';
export {startSimple} from './first-task.js?v=8656280eefd6';
export {mergeOpening} from './opening-record.js?v=3c424c1c7a95';
export {yesterday, reviewLine} from './revisit.js?v=5305dd46a1a6';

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
