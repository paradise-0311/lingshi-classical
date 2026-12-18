// The dashboard does not import the grading engine until its controls are on screen.
export {loadBank, checkedData, loadFailure, reviewable} from './growth.js?v=b1dba9cfbaeb';
export {GrowthStore, localNotice, exitTemporary} from './growth-store.js?v=17c257740b29';
export {ensureTask} from './recommendation.js?v=077296726a2d';
export {startSimple} from './first-task.js?v=5a91d01b7f8f';
export {mergeOpening} from './opening-record.js?v=88ea10fb08e0';
export {yesterday, reviewLine} from './revisit.js?v=a0920b1f31b9';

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
