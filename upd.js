// 새 판 안내: 서비스 워커(sw.js)가 새 판을 받으면 알리고, 누르면 다시 연다. 저절로 다시 열지는 않는다. 두 언어를 함께 담는다.
// BUILT은 지금 돌고 있는 코드의 날짜이다. 올릴 때마다 sw.js의 VERSION과 함께 바꾼다
const BUILT='2027-01-01.2',STAGE='0.1'; // STAGE: 완성도. 큰 고비에서만 관리자가 정해 올리고, 정식으로 내놓을 때 1.0으로 한다
const $=i=>document.getElementById(i),T=(k,e)=>window.UILANG==='en'?e:k,sw=navigator.serviceWorker;
const el=(n,t)=>{const e=document.createElement(n);if(t!=null)e.textContent=t;return e},btn=t=>{const b=el('button',t);b.type='button';return b};
const css=el('style');css.textContent=`#updv{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}#updv button{min-height:44px;padding:6px 14px;font-size:14px}
#updb{position:fixed;z-index:6;left:12px;right:12px;bottom:16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 12px 12px 16px;border-radius:12px;background:var(--bar);border:1px solid var(--sky)}#updb[hidden],body:has(#ed:not([hidden])) #updb,.full #updb{display:none}#updb p{flex:1 1 220px;margin:0;font-size:15px;line-height:1.5;word-break:keep-all}.sided #updb{left:calc(var(--side) + 12px)}`;document.head.append(css);

const line=el('p'),ver=el('span',T(`프리뷰 ${STAGE} · ${BUILT}`,`Preview ${STAGE} · ${BUILT}`)),ask=btn(T('새 판 확인','Check for updates'));line.id='updv';ver.setAttribute('role','status');line.append(ver,ask);$('adlg')?.querySelector('.legal')?.before(line);if($('stage'))$('stage').textContent=ver.textContent; // 첫 화면에는 번호만, 새 판 확인은 안내 창에 둔다
const bar=el('div'),msg=el('p',T('모아글방 새 판을 받았습니다. 다시 열면 바뀝니다. 보관한 문서와 표시는 그대로 남습니다.','A new version of MoaReads is ready. Reload to use it. Your documents and highlights are kept.')),go=btn(T('다시 열기','Reload')),later=btn(T('나중에','Later'));
bar.id='updb';bar.hidden=true;bar.setAttribute('role','status');go.className='pick';bar.append(msg,go,later);document.body.append(bar);
go.addEventListener('click',()=>location.reload());later.addEventListener('click',()=>bar.hidden=true);

let ready=false,last=Date.now();
if(!sw)ask.hidden=true;else{
  let had=!!sw.controller; // 처음 설치할 때는 새 판이 아니므로 알리지 않는다
  sw.addEventListener('controllerchange',()=>{if(!had){had=true;return}ready=true;bar.hidden=false;ver.textContent=T('새 판을 받았습니다.','A new version is ready.');ask.textContent=T('다시 열기','Reload');ask.disabled=false});
  // 앱을 닫지 않고 오래 쓰면 새 판을 찾지 않으므로, 화면으로 돌아올 때 30분에 한 번 확인한다
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!ready&&Date.now()-last>18e5){last=Date.now();sw.getRegistration().then(r=>r?.update()).catch(()=>{})}});
  ask.addEventListener('click',async()=>{
    if(ready)return location.reload();ask.disabled=true;ver.textContent=T('확인하는 중…','Checking…');last=Date.now();
    try{
      if(!navigator.onLine)throw Error('offline');const r=await sw.getRegistration();if(!r)throw Error('no registration');await r.update();const w=r.installing||r.waiting;
      if(w){ver.textContent=T('새 판을 받는 중… 잠시 기다려 주세요.','Downloading the new version…');w.addEventListener('statechange',()=>{if(w.state==='redundant'&&!ready){ver.textContent=T('새 판을 받지 못했습니다. 인터넷 연결을 확인하세요.','Could not download it. Check your connection.');ask.disabled=false}});return}
      if(!ready){ver.textContent=T(`프리뷰 ${STAGE} · ${BUILT}. 가장 새 판입니다.`,`Preview ${STAGE} · ${BUILT}. Up to date.`);ask.disabled=false}
    }catch(e){console.error('update',e);if(!ready){ver.textContent=T('확인하지 못했습니다. 인터넷 연결을 확인하세요.','Could not check. Check your connection.');ask.disabled=false}}
  });
}

// 사용법: 한국어 화면에서는 그림 설명서(guide.html)를 연다. 그 안의 "글 설명서"는 ./?help=text로 돌아와 앱에 든 글 설명서를 연다. 영어 그림 설명서는 아직 없다
let plain=false;
addEventListener('click',e=>{if(plain||window.UILANG==='en'||e.target.id!=='help')return;e.stopImmediatePropagation();location.href='guide.html'},true);
if(new URLSearchParams(location.search).get('help')==='text'){history.replaceState(history.state,'',location.pathname);plain=true;$('help')?.click();plain=false}
