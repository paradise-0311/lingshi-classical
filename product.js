export const product = Object.freeze({brand: '领世文学', name: '词之以恒', description: '初中文言词语学习工具'});
export const homeTitle = (product.name || product.description) + ' · ' + product.brand;
export function brand() {
  document.querySelector('.brand-name').textContent = product.brand;
  document.querySelector('.product').textContent = '· ' + (product.name || product.description);
  document.querySelector('.logo').setAttribute('aria-label', homeTitle + '，返回首页');
  document.title = homeTitle;
  for (const tag of document.querySelectorAll('meta[property="og:title"], meta[name="twitter:title"]')) tag.content = homeTitle;
}
