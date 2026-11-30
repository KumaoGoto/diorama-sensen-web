(function(){
'use strict';
const SITE={
  title:'ジオラマ戦線',
  hashtag:'#ジオラマ戦線',
  url:'https://diorama-sensen.kumao.app/',
  description:'夜の模型部室。塗り残しのグレーのどうぶつたちが、ジオラマを灰色に戻しはじめた。塗装済みのどうぶつ小隊を指一本で率いて、台座をひとつずつ塗り戻そう。',
  contact:'support.kumaogoto@gmail.com',
  versus:'',
};
const WEB_VERSION='1.0.0';
const MARK=(()=>{ try{ const s=(document.currentScript&&document.currentScript.src)||''; const m=/\/v\/([0-9a-f]{6,})\/js\/web\.js/.exec(s); return m?m[1].slice(0,7):''; }catch(e){ return ''; } })();
const LICENSES=[
  ['three.js の使用許諾','assets/licenses/three.js-LICENSE.txt'],
  ['字体（Zen Maru Gothic）の使用許諾','assets/licenses/OFL-ZenMaruGothic.txt'],
];
const PRIVACY='privacy.html';
const STREAM='streaming.html';
let g=null;
const $=id=>document.getElementById(id);
function el(tag,cls,text){ const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
function link(text,href,blank){ const a=el('a',null,text); a.href=href; if(blank){ a.target='_blank'; a.rel='noopener'; } return a; }
const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const phase=()=>{ try{ return g&&typeof g.phase==='function'?String(g.phase()):''; }catch(e){ return ''; } };
function renderTitle(){
  const box=$('web-title'); if(!box||box.firstChild) return;
  const p=el('p','dsw-tl');
  p.append(el('span','dsw-tl-v',`ブラウザ版 ${WEB_VERSION}`),el('span','dsw-dot'),link('プライバシー',PRIVACY),el('span','dsw-dot'),link('配信OK',STREAM));
  box.append(p);
}
function fillFoot(box){
  if(!box||box.firstChild) return;
  const f=el('div','dsw-foot');
  f.append(el('p','dsw-ver',`ブラウザ版 ${WEB_VERSION}${MARK?`（${MARK}）`:''}`));
  const ul=el('ul','dsw-links');
  for(const [t,h,blank] of [['プライバシーポリシー',PRIVACY,false],['配信・動画のガイドライン',STREAM,false]].concat(LICENSES.map(([a,b])=>[a,b,true]))){ const li=el('li'); li.append(link(t,h,blank)); ul.append(li); }
  f.append(ul);
  box.append(f);
}
let watched=null;
function watchSheet(box){
  const body=box&&box.closest?box.closest('.sheet-body'):null;
  if(!body||body===watched||typeof MutationObserver!=='function') return;
  watched=body;
  try{ new MutationObserver(()=>{ const f=$('web-foot'); if(f&&!f.firstChild&&body.contains(f)) fillFoot(f); }).observe(body,{childList:true}); }catch(e){}
}
function registerSW(){
  try{
    if(!('serviceWorker' in navigator)||location.protocol!=='https:') return;
    let n=0;
    const t=setInterval(()=>{ if(!$('loading')||++n>=60){ clearInterval(t); navigator.serviceWorker.register('sw.js').catch(()=>{}); } },250);
  }catch(e){}
}
let reloadWanted=false;
function quiet(){
  const p=phase();
  if(p!=='title'&&p!=='base') return false;
  const sh=$('sheet'), r=$('result');
  return !(sh&&!sh.hidden)&&!(r&&!r.hidden);
}
function reloadNow(){
  if(!reloadWanted||!quiet()) return false;
  reloadWanted=false; location.reload(); return true;
}
try{
  if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message',e=>{ const d=e.data; if(isObj(d)&&d.type==='ds-update'){ reloadWanted=true; if(phase()==='title') reloadNow(); } });
}catch(e){}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) reloadNow(); });
window.DS_WEB={
  attach(api){
    g=isObj(api)?api:null;
    try{ renderTitle(); }catch(e){ try{ console.error('web',e); }catch(_){} }
    registerSW();
  },
  shareInfo(){
    const urlFor=q=>SITE.url+(typeof q==='string'&&/^(c=[0-9.]{1,40}|r=[0-9]{6})$/.test(q)?'?'+q:'');
    return {
      title:SITE.title, url:SITE.url, hashtag:SITE.hashtag, urlFor,
      links:(text,q)=>{ const u=urlFor(q); return [
        ['X に投稿','https://x.com/intent/tweet?text='+encodeURIComponent(String(text)+'\n'+SITE.hashtag)+'&url='+encodeURIComponent(u)],
        ['LINE で送る','https://social-plugins.line.me/lineit/share?url='+encodeURIComponent(u)+'&text='+encodeURIComponent(String(text))],
      ]; },
    };
  },
  versusUrl(){ return /^wss:\/\/[A-Za-z0-9.-]+\/?$/.test(SITE.versus)?SITE.versus.replace(/\/$/,''):''; },
  onSettings(box){
    try{ fillFoot(box); watchSheet(box); }catch(e){ try{ console.error('web',e); }catch(_){} }
  },
};
})();
