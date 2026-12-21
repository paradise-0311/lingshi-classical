// The first 16 entries on both sides are permanent, as are all subsequent indices.
// Keep display grouping separate from the login key if the picker changes later.
export const openings=['行吟','山水','天光','四时','庭院'];
export const endings=['灵物','草木','山川','风月','书斋'];
function words(s){
  const list=s.trim().split(/\s+/);
  if(list.length!==200||new Set(list).size!==200||list.some(x=>!/^[\u4e00-\u9fff]{2}$/.test(x)))throw Error('word list');
  return Object.freeze(list);
}
export const scenes=words(`
听雨 追风 望月 踏雪 寻梅 观星 逐浪 听泉 问竹 拾光
探春 枕云 采露 栖霞 听松 看海 乘风 临溪 迎晓 读山
揽月 访秋 吟风 折柳 泛舟 采菊 听潮 寻芳 扶摇 凌波
携琴 披星 乘槎 吹笛 赏荷 凭栏 闻香 拾翠 观澜 寻幽

青山 远山 南山 西岭 北山 空山 云山 春山 碧山 千峰
山间 松间 竹间 林间 云间 花间 溪边 湖畔 江畔 水岸
江南 塞北 长安 天涯 海上 江上 湖上 山中 岭上 桥头
沧海 沧江 清溪 碧溪 长河 平湖 前川 芳洲 烟波 汀洲

星河 星野 星垂 星霜 星明 银河 天河 银汉 云汉 河汉
晓月 新月 明月 秋月 皓月 霜月 月落 月夜 月白 月明
朝霞 晚霞 晨曦 暮色 夕照 斜阳 落日 余晖 霞光 云影
天青 碧空 晴空 长空 云外 云深 云起 雾中 雨后 雪后

初春 早春 暮春 阳春 仲春 春日 春风 春雨 春深 春晓
初夏 盛夏 长夏 夏夜 暑雨 荷风 仲夏 清夏 立夏 小满
新秋 初秋 深秋 晚秋 清秋 秋风 秋水 秋晴 秋江 白露
初冬 隆冬 冬至 残雪 初雪 霜天 霜晨 瑞雪 晴雪 寒山

东篱 南窗 西窗 北窗 小院 庭前 阶前 檐前 窗前 帘外
书窗 书香 墨香 砚边 挑灯 灯前 卷中 诗中 词中 画里
桃源 杏林 兰亭 柳岸 梅边 松林 竹里 花前 荷塘 竹溪
长亭 古道 小桥 石桥 渡口 溪亭 山亭 水榭 松风 竹影
`);
export const friends=words(`
白鹿 小鹤 青鸟 熊猫 白鲸 小狐 云雀 松鼠 小兔 锦鲤
海豚 小熊 小猫 银狐 小象 飞燕 白鹤 青鸾 白鹭 沙鸥
归雁 飞鸿 黄鹂 青雀 紫燕 流萤 蝴蝶 蜻蜓 鸣蝉 玉兔
麋鹿 游鱼 喜鹊 翠鸟 大鹏 鸿鹄 春燕 纸鸢 青鸥 灵犀

修竹 青竹 翠竹 新笋 苍松 青松 松柏 古柏 梧桐 碧梧
红枫 枫叶 芭蕉 银杏 杨柳 垂柳 柳絮 嫩柳 乔木 芳草
幽兰 芷兰 蕙兰 兰草 红梅 寒梅 腊梅 桃花 杏花 梨花
海棠 荷花 芙蓉 青莲 芰荷 桂花 金桂 黄菊 雏菊 木棉

远岫 山岚 轻岚 青峰 翠微 峰峦 山色 云岭 峻岭 层峦
澄江 长江 清江 大江 江流 水云 碧波 微澜 涟漪 清波
清泉 流泉 飞泉 溪流 流水 飞瀑 潮声 浪花 细浪 海潮
孤帆 轻舟 小舟 扁舟 归帆 渔舟 远帆 渔火 烟树 沙洲

清风 微风 和风 轻风 长风 竹风 晚风 晨风 晓风 金风
细雨 小雨 夜雨 甘霖 轻雪 飞雪 暮雪 霜华 朝露 清露
白云 流云 轻云 彩云 霞衣 霁色 晴光 晨光 曙光 天光
清辉 月华 星光 星辰 启明 北斗 残阳 虹影 疏影 暗香

书生 少年 墨客 诗客 行者 行人 游子 旅人 过客 归客
小童 书童 琴童 牧童 樵夫 渔翁 舟子 樵子 词客 隐士
青衫 布衣 斗笠 竹杖 芒鞋 竹笛 玉笛 洞箫 鸣琴 瑶琴
琴声 钟声 书声 笔墨 诗笺 诗卷 砚台 书灯 长歌 清音
`);
// 0..255 are legacy display names, never login identifiers. For new names,
// tag 0 means no number, 1..10 one digit, 11..110 two digits including 00.
export const first=256,limit=first+200*200*111;
export const claimed=code=>Number.isInteger(code)&&code>=first&&code<limit;
export function encodeName(a,b,tail=''){
  if(!Number.isInteger(a)||!Number.isInteger(b)||!scenes[a]||!friends[b]||typeof tail!=='string'||!/^\d{0,2}$/.test(tail))return null;
  return first+(a*200+b)*111+(tail.length===0?0:(tail.length===1?1:11)+Number(tail));
}
export function decodeName(code){
  if(code===null||code===''||code===undefined)return null;
  const c=Number(code);
  if(!Number.isInteger(c)||c<0||c>=limit)return null;
  if(c<first)return [c>>4,c%16,''];
  const pair=Math.floor((c-first)/111),tag=(c-first)%111;
  return [Math.floor(pair/200),pair%200,!tag?'':tag<=10?String(tag-1):String(tag-11).padStart(2,'0')];
}
export function nickname(code){
  const p=decodeName(code);
  return p?scenes[p[0]]+friends[p[1]]+p[2]:'';
}
export function parseName(text){
  const s=String(text).trim().normalize('NFKC');
  return encodeName(scenes.indexOf(s.slice(0,2)),friends.indexOf(s.slice(2,4)),s.slice(4));
}
