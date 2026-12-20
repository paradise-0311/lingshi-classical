// Codes are stored in PostgreSQL. Keep both lists in stable order.
export const scenes=['听雨','追风','望月','踏雪','寻梅','观星','逐浪','听泉','问竹','拾光','探春','枕云','采露','栖霞','听松','看海'];
export const friends=['白鹿','小鹤','青鸟','熊猫','白鲸','小狐','云雀','松鼠','小兔','锦鲤','海豚','小熊','小猫','银狐','小象','飞燕'];
export function nickname(code){
 if(code===null||code===undefined||code==='')return '';
 const n=Number(code);
 return Number.isInteger(n)&&n>=0&&n<256?scenes[n>>4]+friends[n%16]:'';
}
