// 正式名称确定后只需填写 name。
export const product = Object.freeze({brand: '领世文学', name: '文言学习试用', description: '课内文言学习'});
export const homeTitle = product.brand + ' · ' + (product.name || product.description);
export function brand() {
  document.querySelector('.brand-name').textContent = product.brand;
  document.querySelector('.product').textContent = '· ' + (product.name || product.description);
  document.querySelector('.logo').setAttribute('aria-label', homeTitle + '，返回首页');
  document.title = homeTitle;
  for (const tag of document.querySelectorAll('meta[property="og:title"], meta[name="twitter:title"]')) tag.content = homeTitle;
}
