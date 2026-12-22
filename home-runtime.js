// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=90037748d9a3';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=a2a6c8f808d1';
export {ensureTask} from './recommendation.js?v=7232251878ee';
export {startSimple} from './first-task.js?v=db3da34bbb29';
export {mergeOpening} from './opening-record.js?v=7d5bd212287d';
export {yesterday, reviewLine} from './revisit.js?v=b4df99d61fd2';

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
