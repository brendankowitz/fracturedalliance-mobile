/* Lays the stills over the game's own skies and writes one board for each shot in shots.json.
   Usage: node promo/trailer/boards.mjs <media dir> [shot number ...]   It reads <media dir>/stills and test-results/shots. */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const H=dirname(fileURLToPath(import.meta.url)),R=resolve(H,'../..'),S=resolve(process.argv[2]??H+'/../media'),A=`file://${R}/design/art/`;
const data=JSON.parse(readFileSync(H+'/shots.json','utf8')).filter(x=>x.n);
const only=process.argv.slice(3).map(Number);
const POSE={room:60,plan:68,failure:40,handset:30,apart:40,drift:40,smile:60}; // The opening's boards are poses of its scenes.
const f=n=>POSE[n]?`file://${S}/poses/${n}/00${POSE[n]}.webp`:`file://${S}/stills/${n}.png`,g=n=>`file://${R}/test-results/shots/${n}.png`;
const sky=(n,p='50% 20%')=>`<i class=sky style="background-image:url(${A}sky-${n}.jpg);background-position:${p}"></i>`;
const pic=(n,x='')=>`<img class=full src="${f(n)}" style="${x}"><img class="full bloom" src="${f(n)}" style="${x}">`;
const SK={apart:'war',drift:'war',engines:'home',gone:'war',fee:'home',anvil:'home',surface:'home',raider:'home',bastion:'war',ferry:'home',playground:'frost',ruin:'home'};
const phone=(n,x='')=>`<img class=ph src="${g(n)}" style="${x}">`;
const shot=x=>{const i=x.img;
 if(i=='lastphone')return `<div style="position:absolute;inset:0;filter:saturate(.75) brightness(1.1)">${pic('phone')}</div><i class=dust></i>`;
 if(i.startsWith('g:')){const n=i.slice(2);return `<i class=bg style="background-image:url(${g(n)})"></i>${phone(n,{plate:'height:150%;top:46%',ram:'height:165%;top:80%'}[n]||'height:190%;top:91%')}`}
 if(i=='trip')return ['ferry','playground','ruin'].map((n,k)=>`<div class=third style="left:${k*33.34}%">${sky(SK[n])}<img src="${f(n)}" style="object-position:${['42%','50%','62%'][k]} 50%"></div>`).join('');
 if(i=='split')return `<div class=half>${sky('frost')}<img src="${f('elder')}" style="object-position:52% 50%"></div><div class=half style="left:50%;border-left:6px solid #0b0a10">${sky('dust')}<img src="${f('odo')}" style="object-position:52% 50%"></div>`;
 if(i=='six')return `<i class=bg style="background-image:url(${f('gone')});opacity:.5"></i><div class=six>${['The engineer','The clerk','The ticket seller','The false vote','The prospectus','The family name'].map((t,k)=>`<b class="${[0,1,3].includes(k)?'x':''}" style="transform:rotate(${[-2,1.4,-.8,1.6,-1.5,2][k]}deg)">${t}</b>`).join('')}</div><p class=under>Somebody kept them burning.</p>`;
 if(i=='gather')return shot({...x,img:'drift'});
 if(i=='black')return '';
 if(i=='title')return `${sky('tribunal','50% 0')}<img class=full src="${f('gone')}" style="opacity:.55;transform:scale(1.25)"><div class=title>${x.title.toUpperCase().replace(' ','<br><em>')}</em><small>Everyone was there. Everyone kept quiet.</small></div>`;
 if(i=='cta')return `${sky('home')}${phone('build','left:21%;transform:translate(-50%,-46%) rotate(-5deg) scale(.86)')}${phone('ram','left:79%;transform:translate(-50%,-46%) rotate(5deg) scale(.86)')}${phone('call','')}<p class=url>Play it free in your browser</p>`;
 const s=x.sky||SK[i];
 return (s=='curtain'?'<i class=curtain></i>':s?sky(s):'')+pic(i)};
const css=`@font-face{font-family:C;font-weight:700;src:url(file://${R}/node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2)}@font-face{font-family:C;font-weight:500;src:url(file://${R}/node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-500-normal.woff2)}
*{box-sizing:border-box}body{margin:0;background:#000}#s{position:relative;width:1120px;height:630px;overflow:hidden;background:#050407;font-family:C;color:#f4ead2}
#s i{position:absolute;inset:0}.sky{background-size:cover}.full{position:absolute;inset:0;width:100%;height:100%}.bloom{filter:brightness(.75) contrast(2.6) blur(16px);mix-blend-mode:screen;opacity:.7}
.bg{background-size:130%;background-position:50% 28%;filter:blur(22px) brightness(.55)}.ph{position:absolute;left:50%;top:50%;height:96%;transform:translate(-50%,-50%);border-radius:26px;box-shadow:0 0 0 7px #15161c,0 0 0 9px #555b66,0 24px 60px #000}
.third,.half{position:absolute;top:0;bottom:0;overflow:hidden}.third{width:33.4%;border-right:5px solid #0b0a10}.half{width:50%}.third img,.half img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.curtain{background:radial-gradient(circle at 50% 42%,#0000 10%,#0009 62%,#000d),repeating-linear-gradient(90deg,#4a0c14 0,#7d1a22 26px,#3a0910 58px,#5a1018 74px)}
.card{position:absolute;left:44px;bottom:34px;font-size:34px;font-weight:700;text-shadow:0 2px 14px #000,0 0 3px #000}.card.mid{left:0;right:0;bottom:auto;top:50%;transform:translateY(-50%);text-align:center;font-size:44px;font-weight:500}.card.mid.low{top:86%}
.six{position:absolute;left:90px;right:90px;top:92px;display:grid;grid-template-columns:repeat(3,1fr);gap:34px 30px}.six b{height:150px;display:grid;place-items:center;text-align:center;font-size:29px;color:#2a1c10;background:radial-gradient(circle at 30% 30%,#d9c08c,#b2935c 70%,#5a4022);border-radius:8px;box-shadow:inset 0 0 26px #3a2410,0 12px 26px #000b;position:relative}.six .x::after{content:"";position:absolute;left:8%;right:8%;top:50%;height:6px;background:#b3261c;transform:rotate(-5deg);border-radius:3px}
.under{position:absolute;left:0;right:0;bottom:26px;margin:0;text-align:center;font-size:36px;font-weight:500}
.title{position:absolute;inset:0;display:grid;place-content:center;text-align:center;font-size:104px;line-height:.95;font-weight:700;letter-spacing:.02em;text-shadow:0 6px 30px #000}.title em{font-style:normal;font-size:124px;color:#ffc877}.title small{font-size:30px;font-weight:500;letter-spacing:0;margin-top:34px}
.url{position:absolute;left:0;right:0;bottom:0;margin:0;padding:60px 0 24px;text-align:center;font-size:38px;font-weight:700;background:linear-gradient(#0000,#000d 60%)}
.dust{background:radial-gradient(circle at 40% 60%,#c9b99a14,#0000 60%)}
#v{position:absolute;inset:0;box-shadow:inset 0 0 130px #000a}`;
mkdirSync(S+'/boards',{recursive:true});
if(!existsSync(R+'/test-results/shots/title.png'))console.error('No pictures of the game yet: npm run screenshots');
let missing=0;
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1120,height:630}});
for(const x of data){if(only.length&&!only.includes(x.n))continue;const mid=[6].includes(x.n);
 const h=`<!doctype html><meta charset=utf8><style>${css}</style><div id=s>${shot(x)}<div id=v></div>${x.card?`<div class="card ${mid?'mid':''} ">${x.card}</div>`:''}</div>`;
 writeFileSync(S+'/boards/t.html',h);await p.goto(`file://${S}/boards/t.html`);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{document.title='MISSING '+i.src}))));
 const t=await p.title();if(t){missing+=1;console.error(x.n,t)};await p.screenshot({path:`${S}/boards/${String(x.n).padStart(2,'0')}.jpg`,type:'jpeg',quality:82})}
await b.close();rmSync(S+'/boards/t.html',{force:true});
if(missing>0)process.exitCode=1;
