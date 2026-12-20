// Shared by the web registration form and the web account service.
// Existing logins keep using the exact password saved at registration.
export const noticeVersion='personal-2026-v3';
export const minLength=8,maxLength=20;
export function passwordError(value){
  if(typeof value!=='string')return '请填写密码。';
  const length=Array.from(value).length;
  if(length<minLength||length>maxLength)return '密码长度应为 '+minLength+'–'+maxLength+' 位。';
  const kinds=[/[A-Z]/,/[a-z]/,/[0-9]/].filter(pattern=>pattern.test(value)).length;
  return kinds>=2?'':'大写字母、小写字母和数字至少要有两类。';
}


