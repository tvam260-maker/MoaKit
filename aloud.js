// 소리로 읽기: 문서, 찍은 글, 번역 대조의 글을 기기에 든 음성으로 읽는다. 글은 기기 밖으로 보내지 않는다. 인터넷 음성과 클로드 음성은 이용자가 고르거나 허락할 때만 쓴다. 두 언어를 함께 담는다
// 여는 법: moaAloud.open({name, units: [{n, name, t} 또는 {n, name, parts: [{k: 'e'|'k', t, lang}]} 또는 {n, name, load: ()=>글}], at: 시작할 차례, key: 자리를 기억할 이름, onClose(n)})
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,A=window.moa,S=window.moaSide,SP=window.speechSynthesis;
const el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e},btn=(t,f,c)=>{const b=el('button',c,t);b.type='button';b.addEventListener('click',f);return b},at=p=>new URL(p,document.baseURI).href;
const inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})();
// 안드로이드 앱 속 화면(WebView)에서는 기기 음성을 부르는 것만으로 화면이 꺼지는 일이 있다. 그런 곳에서는 아예 부르지 않는다
const UA=navigator.userAgent,BR=(navigator.userAgentData?.brands||[]).map(b=>b.brand).join(),WV=/Android/.test(UA)&&(/; wv\)|WebView/.test(UA+BR)||!!window.MOA_AI&&!!BR&&!/Google Chrome|Samsung|Edge|Opera|Whale|Brave/.test(BR+UA));
if(!inWide&&(SP&&!WV||window.MOA_AI)&&A&&$('read')){
  const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
  const O={rate:1,size:28,tap:true,han:en?'zh':'ko',voice:{},...load('aloud',{})},keep=()=>store('aloud',O);
  // 낭독이 도중에 끊긴 일을 남긴다. 제대로 닫으면 지운다. 새 판이 나오면 클로드가 열려 있던 화면을 새로 고치므로 그것과 갑자기 꺼진 것을 나누어 적는다
  const cut=load('aloudlive',null);let live=null;store('aloudlive',null);const step1=t=>{if(live){live.step=t;store('aloudlive',live)}};
  // 기기 음성을 부르다 갑자기 꺼졌으면 다음에는 바로 부르지 않고 어떻게 할지 묻는다. 그때 쓰던 목소리는 저절로 고르지 않는다
  O.skip??=[];if(cut&&!cut.end&&cut.dev){if(!cut.v){O.bad=1;O.badok=0}else{if(!O.skip.includes(cut.v))O.skip.push(cut.v);for(const l in O.voice)if(O.voice[l]===cut.v)delete O.voice[l]}keep()}
  if(!O.v3){O.v3=1;if(O.skip.length)O.bad=0;keep()}
  const box1=(m,g)=>new Promise((ok,no)=>{const r=indexedDB.open('moa-aloud',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=()=>no(r.error);r.onsuccess=()=>{const x=r.result,t=x.transaction('kv',m),q=g(t.objectStore('kv'));t.oncomplete=()=>{x.close();ok(q.result)};t.onerror=t.onabort=()=>{x.close();no(t.error)}}});
  let touched=false;const dev=()=>!!SP&&!WV&&!O.bad,touch=()=>{if(touched||!dev())return;touched=true;if(live)live.dev=1;SP.addEventListener?.('voiceschanged',()=>{if(se&&!se.hidden)fill()})},hush=()=>{if(touched&&(SP.speaking||SP.pending))SP.cancel();if(cv&&talk){talk=false;halt=Promise.race([Promise.resolve().then(()=>cv.stop()).catch(()=>{}),new Promise(k=>setTimeout(k,600))])}};let talk=false,halt=null;
  // 클로드 음성: 클로드 안에서 연 판에만 있다. 읽는 글이 클로드로 가므로 한 번 허락을 받는다
  let noC=false,cv=null,cvP;const claudeV=()=>cvP??=Promise.race([(async()=>{try{return await window.claude?.use?.('tts')||null}catch{return null}})(),new Promise(k=>setTimeout(k,WV&&noC?1500:9000,null))]).then(x=>{cv=x;noC=!x;if(!x)cvP=null;return x});if(window.MOA_AI)claudeV();
  const byClaude=()=>!!window.MOA_AI&&(O.eng==='c'||!dev());
  const HAN=/\p{Script=Han}/u,HG=/[가-힣]/,KN=/[ぁ-ヿ]/;

  /* ---------- 한자 독음 ---------- */
  // 브라우저의 한국어 정렬에는 한자의 음이 들어 있다. 거기 없는 글자와 한문에서 달리 읽는 글자는 아래 표를 쓴다
  const VAR={青:'靑',清:'淸',絕:'絶',鄉:'鄕',舉:'擧',飲:'飮',既:'旣',眾:'衆',慎:'愼',為:'爲',教:'敎',真:'眞',顏:'顔',產:'産',說:'說',録:'錄',黃:'黃',兌:'兌',悅:'悅',溫:'溫',強:'强',餘:'餘',吿:'告',无:'無',翱:'翶',礡:'礴'};
  const ONE={慎:'신',愼:'신',摶:'단',靑:'청',榆:'유',湌:'찬',蟪:'혜',蛄:'고',絶:'절',鴳:'안',翶:'고',鄕:'향',擧:'거',爝:'작',旣:'기',鷯:'료',飮:'음',礴:'박',呺:'효',洴:'병',澼:'벽',鬻:'육',狌:'성',犛:'리',衆:'중',窅:'요',則:'즉',樂:'락',不:'불',女:'여',穅:'강',率:'솔',徵:'징'};
  const WORD=Object.entries({'不亦說':'불역열','賢賢易色':'현현역색','其諸':'기저','告諸':'고저','好惡':'호오','惡乎':'오호','色邪':'색야','極邪':'극야','數數然':'삭삭연','說吳王':'세오왕','不龜手':'불균수','龜手':'균수','藐姑射':'막고야','淖約':'작약','音樂':'음악','禮樂':'예악','樂記':'악기','三省':'삼성','金剛':'금강','般若':'반야','菩提':'보리','波羅蜜':'바라밀','解脫':'해탈','南無':'나무','什麽':'십마','見性':'견성','復次':'부차','便是':'변시','度量':'도량','道場':'도량','十方':'시방','頓悟漸修':'돈오점수','不立文字':'불립문자','契丹':'거란','洞察':'통찰','遊說':'유세','說樂':'열락','比率':'비율','能率':'능률','宅內':'댁내','暴惡':'포악','差別':'차별'}).sort((a,b)=>b[0].length-a[0].length);
  const HEADS={녀:'여',뇨:'요',뉴:'유',니:'이',랴:'야',려:'여',례:'예',료:'요',류:'유',리:'이'},ini=h=>(h.charCodeAt(0)-0xac00)/588|0,fin=h=>(h.charCodeAt(0)-0xac00)%28,make=(i,h)=>String.fromCharCode(0xac00+i*588+(h.charCodeAt(0)-0xac00)%588);
  // 두음법칙: 첫소리 ㄹ은 ㄴ으로, ㅣ나 ㅣ계 겹홀소리 앞의 ㄹ·ㄴ은 ㅇ으로
  const head=h=>{const i=ini(h),v=((h.charCodeAt(0)-0xac00)%588)/28|0,y=[2,3,6,7,12,17,20].includes(v);return i===5?make(y?11:2,h):i===2&&y?make(11,h):h};
  let co;const byOrder=c=>{if(co===undefined){co=null;try{const k=new Intl.Collator('ko'),f=x=>{let a=0xac00,b=0xd7a4;while(a<b){const m=a+b>>1;if(k.compare(String.fromCharCode(m),x)<=0)a=m+1;else b=m}return a>0xac00&&a<0xd7a4?String.fromCharCode(a-1):''};if(f('國')==='국'&&f('心')==='심')co=f}catch{}}return co?co(c):''};
  let more=null,moreP;const table=()=>moreP??=fetch(at('lib/hanzi.json')).then(r=>r.json()).then(t=>{more=new Map();for(const x of[t.ko||{},t.kt||{}])for(const[h,v]of Object.entries(x))for(const c of v)more.set(c,h)}).catch(e=>console.error(e));
  const seen=new Map(),sound=c=>{let h=seen.get(c);if(h===undefined){const k=VAR[c]||c;h=ONE[c]||ONE[k]||byOrder(k)||more?.get(c)||more?.get(k)||'';if(h||more)seen.set(c,h)}return h};
  // 이어진 한자들을 한글 독음으로. 음을 모르는 글자는 그대로 둔다
  function eum(s){
    let o='';for(let i=0;i<s.length;){const w=WORD.find(([k])=>s.startsWith(k,i));if(w){o+=w[1];i+=w[0].length;continue}const c=String.fromCodePoint(s.codePointAt(i));i+=c.length;let h=sound(c)||c;
      if(c==='不'&&i<s.length){const n=sound(String.fromCodePoint(s.codePointAt(i)));if(n&&[3,12].includes(ini(n)))h='부'}o+=h}
    return o&&/[가-힣]/.test(o[0])?head(o[0])+o.slice(1):o;
  }
  const RUN=/\p{Script=Han}+/gu;
  // 우리말 글 속의 한자: "도(道)"처럼 음을 이미 적었으면 괄호를 읽지 않고, 나머지는 독음으로 바꾼다
  const mixed=t=>t.replace(/\s*[(（〔\[]\s*([\p{Script=Han}\s·,、]+)\s*[)）〕\]]/gu,(m,h,i,all)=>{const b=[...eum(h.replace(/[^\p{Script=Han}]/gu,''))].length;return/[가-힣]\s*$/.test(all.slice(0,i))&&b?'':' '+h+' '}).replace(RUN,eum);

  /* ---------- 문장 나누기 ---------- */
  let SENT=/(?<=[.!?。！？]["”’')\]」』]*)\s+(?=\S)/gu,langOf=()=>'en';const mods=()=>import(at('pair-align.js')).then(m=>{SENT=m.SENT;langOf=m.langOf}).catch(e=>console.error(e));
  // 문장 끝에 붙은 각주 번호("Lisp.1 Looking")에서도 나누고, 번호는 소리 내지 않는다
  const NOTE=/(?<=[\p{Ll}가-힣)”"’][.!?]|[.!?][”"’)])\d{1,3}\s+(?=[\p{Lu}가-힣“"‘])/gu;
  function sentences(t,k,lang){
    const o=[];for(const p of String(t).split(/\n+/)){const q=p.replace(/[ \t\u00a0]+/g,' ').trim();if(!q)continue;const C=[...new Set([0,...[...q.matchAll(SENT)].map(m=>m.index),...[...q.matchAll(NOTE)].map(m=>m.index+m[0].length),q.length])].sort((a,b)=>a-b),L=[];
      for(let i=0;i<C.length-1;i++){const s=q.slice(C[i],C[i+1]).trim();if(!s)continue;const z=L.at(-1);if(z&&(/^(\p{L}|\d{1,3}|[ivxIVX]{1,4}|(Mr|Mrs|Dr|St|Prof|cf|vol|pp?|No|vs))\.$/u.test(z.t.split(' ').at(-1))&&z.t.length<12||/\b(Mr|Mrs|Dr|St|Prof|cf|vol|pp?|No|vs)\.$/.test(z.t)||/^\p{Ll}/u.test(s)&&/\p{Script=Latin}/u.test(s[0])||s.length<2))z.t+=' '+s;else L.push({t:s,k,lang})}
      if(L.length)L[0].br=1;o.push(...L)}
    return o;
  }
  let latin='en',docl=en?'en':'ko'; // docl: 쪽 번호처럼 글자가 없는 토막은 문서의 언어로 읽는다
  const tongue=s=>{const t=s.t,n=t.replace(/[^\p{L}]/gu,'').length||1,h=(t.match(/[가-힣]/g)||[]).length,c=(t.match(/\p{Script=Han}/gu)||[]).length;if(KN.test(t))return'ja';if(h&&h/n>.15)return'ko';if(c/n>.4)return'zh';if(s.lang&&!/^(ko|zh|ja)$/.test(s.lang))return s.lang;return/\p{L}/u.test(t)?latin:s.lang||docl};
  // 소리 내어 읽을 글로 다듬는다. 화면의 글은 바꾸지 않는다
  function speakable(s){
    let l=tongue(s),t=s.t.replace(/((?:[\p{Ll}가-힣)”"’][.!?]|[.!?][”"’)]))\d{1,3}$/u,'$1').replace(/https?:\/\/\S+/g,T(' 링크 ',' link ')).replace(/\s\|\s/g,', ').replace(/[*_#`~]+(?=\S)|(?<=\S)[*_`~]+/g,'').replace(/[『』「」《》〈〉【】]/g,' ').replace(/[•▪◦●■□◆◇※]/g,' ').replace(/(\.\s*){4,}|…{2,}/g,', ').replace(/—|―|–{1,2}(?=\s)/g,', ');
    if(l==='ko')t=mixed(t);else if(l==='zh'&&O.han==='ko'){t=t.replace(RUN,eum).replace(/[，、；：]/g,', ').replace(/[。！]/g,'. ').replace(/？/g,'? ');l='ko'}
    // 길면 끊긴다. 쉼표나 빈칸에서 나누어 차례로 읽는다
    const o=[];t=t.replace(/\s+/g,' ').trim();while(t.length>180){let k=Math.max(t.lastIndexOf(', ',170),t.lastIndexOf('; ',170),t.lastIndexOf('，',170),t.lastIndexOf('、',170));if(k<60)k=t.lastIndexOf(' ',170);if(k<60)k=170;o.push(t.slice(0,k+1).trim());t=t.slice(k+1).trim()}if(/[\p{L}\p{N}]/u.test(t))o.push(t);return[l,o.filter(x=>/[\p{L}\p{N}]/u.test(x))];
  }

  /* ---------- 음성 ---------- */
  const TAG={ko:'ko-KR',en:'en-US',zh:'zh-CN',ja:'ja-JP',de:'de-DE',fr:'fr-FR',es:'es-ES',ru:'ru-RU',el:'el-GR',da:'da-DK'},LN={ko:T('한국어','Korean'),en:T('영어','English'),zh:T('중국어','Chinese'),ja:T('일본어','Japanese'),de:T('독일어','German'),fr:T('프랑스어','French'),es:T('스페인어','Spanish'),la:T('라틴어','Latin'),da:T('덴마크어','Danish')};
  const voices=l=>(touched?SP.getVoices():[]).filter(v=>v.lang.replace('_','-').toLowerCase().startsWith(l)),far=v=>v&&v.localService===false;
  // 기기 음성만 저절로 고른다. 인터넷 음성은 이용자가 목록에서 골랐을 때만 쓴다
  // 크롬이 윈도우의 Heami 음성을 부르다 화면이 꺼지는 일이 있어 저절로 고르지 않는다
  const risky=v=>!O.risk&&/Heami/.test(v.name)&&/Windows/.test(UA)&&!/Edg\//.test(UA),avoid=v=>O.skip.includes(v.voiceURI)||risky(v);
  function pick(l){const V=voices(l),w=O.voice[l],s=w&&V.find(v=>v.voiceURI===w);if(s)return s;const L=V.filter(v=>!far(v)&&!avoid(v)),t=(TAG[l]||'').toLowerCase();return L.find(v=>v.default&&v.lang.replace('_','-').toLowerCase()===t)||L.find(v=>v.lang.replace('_','-').toLowerCase()===t)||L[0]||null}
  const shunned=l=>voices(l).find(v=>!far(v)&&avoid(v))

  /* ---------- 화면 ---------- */
  const css=el('style');css.textContent=`#aldlg{width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:#0b161b;color:#fff;overflow:hidden}#aldlg[open]{display:flex;flex-direction:column}
#alhd{display:flex;gap:8px;align-items:center;padding:8px 12px;background:var(--bar)}#alhd b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}#alhd span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}#alhd b{min-width:0}#alhd button{flex:none}#aldlg [hidden]{display:none!important}#aldlg button{min-height:52px;margin:0;width:auto}
#altx{flex:1;overflow:auto;padding:20px 20px 0;line-height:1.7;word-break:keep-all;overflow-wrap:anywhere;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;outline-offset:-4px}#altx>div{max-width:34em;margin:0 auto;padding-bottom:40vh}#altx p{margin:0 0 .8em;font-size:inherit;line-height:inherit;color:inherit}#altx span{font-size:inherit}#altx p:lang(zh){word-break:normal}#altx span{color:#d5dfe2;border-radius:6px;box-decoration-break:clone;-webkit-box-decoration-break:clone}#altx span.rg{text-decoration:underline;text-decoration-color:var(--sky);text-decoration-thickness:3px;text-underline-offset:.25em}#altx span.on{background:#ffe9b8;color:#101c21;padding:.08em .12em;margin:0 -.12em}
#almsg{padding:8px 16px;background:#24434f;font-size:17px;line-height:1.5}#almsg button,#almsg select{margin:8px 8px 0 0}#almsg select,#alset select{font:inherit;font-size:17px;min-height:48px;max-width:100%;padding:6px 10px;border:1px solid var(--line);border-radius:var(--r);background:var(--bg);color:var(--ink)}
#alct{display:grid;grid-template-columns:1fr 1.4fr 1fr;gap:8px;padding:10px 12px;background:var(--bar)}#alct button{min-height:76px;font-size:20px;padding:4px 6px;line-height:1.25}#alct #alpl{background:var(--sky);color:var(--dark);font-size:24px}
#alset{display:flex;flex-wrap:wrap;gap:8px;padding:10px 12px;background:var(--bar);max-height:42dvh;overflow:auto;border-top:1px solid var(--line)}#alset label{display:flex;gap:8px;align-items:center;font-size:17px;min-height:48px}#alset input{width:26px;height:26px}
#aldlg.dim{background:#000}#aldlg.dim>:not(#altx):not(#aldk){display:none}#aldlg.dim #altx{opacity:0}#aldk{display:none}#aldlg.dim #aldk{display:block;position:absolute;right:12px;top:12px;background:#000;color:#5b666a;border-color:#2a3134}
#aldlg>:not(#altx){flex:none}#altx{min-height:0}
@media(max-height:760px) and (min-width:700px){#alct{grid-template-columns:repeat(6,1fr);padding-block:8px}#alct button{min-height:60px;font-size:18px}#alct #alpl{font-size:21px}#altx>div{padding-bottom:20vh}}
@media(max-height:480px){#alct button{min-height:48px;font-size:16px}#alhd{padding-block:4px}#aldlg button{min-height:44px}#alset{max-height:44dvh}}
#aldlg.set #almsg.tip{display:none}
@media(max-width:699px){#alset{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;padding:8px 12px;max-height:none;flex:0 1 auto!important;min-height:0}#alset>*{grid-column:span 3}#alset #alrt,#alset .sp{grid-column:span 2}#alset select{width:100%;font-size:16px}#alset button,#alset select,#alset label{min-height:46px;font-size:16px;padding-block:4px}#alset label{grid-column:1/-1}
#aldlg.set #alct>:nth-child(n+4){display:none}#aldlg.set #alct button{min-height:56px}#aldlg.set #altx{min-height:150px}}
@media(min-width:900px){#alct{padding-inline:max(12px,calc((100vw - 900px)/2))}#altx{padding-top:36px}}`;document.head.append(css);
  let d,box,pl,ti,pg,ms,se,vs,md,X=null,u=0,L=[],i=0,on=false,tok=0,lock=null,wait=0,heard=false,R=null,mode='';

  function build(){
    d=el('dialog');d.id='aldlg';d.setAttribute('aria-label',T('소리로 읽기','Read aloud'));
    const h=el('div');h.id='alhd';ti=el('b');pg=el('span');const sb=btn(T('설정','Settings'),()=>{sets(se.hidden)});sb.id='alsb';sb.setAttribute('aria-expanded','false');h.append(btn(T('첫 화면','Home'),()=>{if(X)X.onClose=null;d.close();window.moaPair?.home?window.moaPair.home():$('home').click()}),btn(T('닫기','Close'),()=>d.close()),ti,pg,sb);
    ms=el('div');ms.id='almsg';ms.hidden=true;ms.setAttribute('role','status');
    box=el('div');box.id='altx';box.tabIndex=0;box.setAttribute('role','region');
    const c=el('div');c.id='alct';pl=btn('',()=>on?stop():play());pl.id='alpl';
    c.append(btn(T('앞 문장','Back'),()=>step(-1)),pl,btn(T('다음 문장','Next'),()=>step(1)),btn(T('앞 쪽','Page back'),()=>jump(-1)),btn(T('읽을 곳','Range'),()=>range()),btn(T('다음 쪽','Page on'),()=>jump(1)));
    const dk=btn(T('화면 켜기','Show screen'),()=>d.classList.remove('dim'));dk.id='aldk';
    se=el('div');se.id='alset';se.hidden=true;
    const rate=k=>{O.rate=Math.min(2.5,Math.max(.5,Math.round((O.rate+k)*100)/100));keep();fill();if(on)play()},size=k=>{O.size=Math.min(72,Math.max(18,O.size+k));keep();look();mark()};
    vs=el('select');vs.setAttribute('aria-label',T('목소리','Voice'));vs.addEventListener('change',()=>{const l=vs.dataset.l;if(vs.value)O.voice[l]=vs.value;else delete O.voice[l];keep();const v=pick(l);note(far(v)?T('이 음성은 인터넷 음성이라, 읽는 글이 음성을 제공하는 회사로 전송됩니다.','This is an online voice: the text being read is sent to the company that provides it.'):'');if(on)play()});
    md=el('select');md.setAttribute('aria-label',T('읽을 글','What to read'));for(const[v,t]of[['k',T('번역문만','Translation only')],['e',T('원문만','Original only')],['ek',T('원문과 번역문 번갈아','Original, then translation')]]){const o=el('option','',t);o.value=v;md.append(o)}md.addEventListener('change',()=>{O.side=md.value;keep();R=null;mode='';const p=on;stop();turn(u,0).then(()=>p&&play())});
    const hs=el('select');hs.setAttribute('aria-label',T('한문 읽기','Classical Chinese'));for(const[v,t]of[['ko',T('한문은 우리말 독음으로','Chinese text in Korean readings')],['zh',T('한문은 중국어 음성으로','Chinese text in a Chinese voice')]]){const o=el('option','',t);o.value=v;hs.append(o)}hs.value=O.han;hs.addEventListener('change',()=>{O.han=hs.value;keep();fill();if(on)play()});
    const tl=el('label'),tc=el('input');tc.type='checkbox';tc.checked=O.tap;tc.addEventListener('change',()=>{O.tap=tc.checked;keep();look()});tl.append(tc,T('글을 두드려 조작하기','Control by tapping the text'));
    const rt=el('b');rt.id='alrt';rt.setAttribute('role','status');const sp1=btn(T('느리게','Slower'),()=>rate(-.1),'sp'),sp2=btn(T('빠르게','Faster'),()=>rate(.1),'sp');se.append(sp1,rt,sp2,btn(T('글자 작게','Smaller text'),()=>size(-4)),btn(T('글자 크게','Larger text'),()=>size(4)),md,hs,vs,tl);for(const x of[rt])x.style.cssText='align-self:center;min-width:3.5em;text-align:center';
    const eg=el('select');eg.id='aleg';eg.setAttribute('aria-label',T('음성 종류','Voice type'));eg.addEventListener('change',()=>{const p=on;stop();O.eng=eg.value;if(eg.value==='d')O.bad=0;keep();fill();note();if(p)play()});
    se.append(btn(T('화면 끄기','Screen off'),()=>{sets(false);d.classList.add('dim');note()}),eg);d.append(h,ms,box,se,c,dk);document.body.append(d);gestures();
    d.addEventListener('close',()=>{live=null;store('aloudlive',null);box1('readwrite',s=>s.delete('last')).catch(()=>{});const n=X?.units[u]?.n,q=X?.vis&&L[i]?spotNow():null;save();stop();free();X?.end?.();const f=X?.onClose;X=null;L=[];d.classList.remove('dim');f?.(n,q)});
    d.addEventListener('keydown',e=>{if(/^(SELECT|INPUT)$/.test(e.target.tagName)||e.altKey||e.ctrlKey||e.metaKey)return;const k={' ':()=>on?stop():play(),ArrowRight:()=>step(1),ArrowLeft:()=>step(-1),PageDown:()=>jump(1),PageUp:()=>jump(-1),'+':()=>size(4),'=':()=>size(4),'-':()=>size(-4)}[e.key];if(!k||e.key===' '&&e.target.tagName==='BUTTON')return;e.preventDefault();k()});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&on){awake();if(!byClaude()&&!SP.speaking&&!SP.pending)play()}});addEventListener('pagehide',()=>{save();if(live){live.end='load';store('aloudlive',live)}store('wakeprobe',0);hush()});
  }
  function sets(v){se.hidden=!v;d.classList.toggle('set',v);const b=$('alsb');b.setAttribute('aria-expanded',v);b.textContent=v?T('설정 닫기','Close settings'):T('설정','Settings');if(v)fill();mark()}
  const look=()=>{box.style.fontSize=O.size+'px';box.setAttribute('aria-label',T('읽는 글','Text'));pl.textContent=on?T('멈춤','Pause'):T('읽기','Read');box.title=''};
  const note=(t='',...b)=>{ms.className='';ms.replaceChildren(t);ms.append(...b);ms.hidden=!t};
  function fill(){
    const eg=$('aleg'),both=!!window.MOA_AI&&!!SP&&!WV&&(!noC||O.eng==='c');eg.hidden=!both;eg.replaceChildren(...[['d',T('기기 음성','Device voice')],['c',T('클로드 음성','Claude voice')]].map(([v,t])=>{const o=el('option','',t);o.value=v;return o}));eg.value=byClaude()?'c':'d';vs.hidden=byClaude();$('alrt').textContent=(byClaude()?Math.min(1.5,Math.max(.7,O.rate)):O.rate).toFixed(1)+T('배','×');md.hidden=!X?.units.some(x=>x.parts);md.value=O.side||'k';const l=L[i]?speakable(L[i])[0]:en?'en':'ko',V=voices(l),w=O.voice[l]||'';vs.dataset.l=l;
    vs.replaceChildren(...[['',T(`${LN[l]||l} 목소리: 자동`,`${LN[l]||l} voice: automatic`)],...V.map(v=>[v.voiceURI,v.name+(far(v)?T(' (인터넷)',' (online)'):'')])].map(([v,t])=>{const o=el('option','',t);o.value=v;return o}));vs.value=V.some(v=>v.voiceURI===w)?w:'';
  }

  /* ---------- 두드리기: 한 번 멈춤·계속, 두 번 다음 문장, 길게 앞 문장 ---------- */
  function gestures(){
    let x=0,y=0,t=0,hold=0,one=0,long=false,down=false;const end=()=>{clearTimeout(hold);down=false};
    box.addEventListener('pointerdown',e=>{if(e.button)return;x=e.clientX;y=e.clientY;t=box.scrollTop;long=false;down=true;clearTimeout(hold);if(O.tap&&!mode)hold=setTimeout(()=>{if(down){long=true;clearTimeout(one);one=0;navigator.vibrate?.(30);step(-1)}},550)});
    box.addEventListener('pointermove',e=>{if(down&&Math.hypot(e.clientX-x,e.clientY-y)>14)end()});box.addEventListener('pointercancel',end);
    box.addEventListener('pointerup',e=>{const was=down;end();if(!was||long||Math.abs(box.scrollTop-t)>6)return;
      if(mode){const s=e.target.closest('span[data-i]');if(s){i=+s.dataset.i;mark();set()}return}
      if(!O.tap){const s=e.target.closest('span[data-i]');if(s){i=+s.dataset.i;play()}return}
      if(one){clearTimeout(one);one=0;step(1)}else one=setTimeout(()=>{one=0;on?stop():play()},290)});
    box.addEventListener('contextmenu',e=>e.preventDefault());
  }

  /* ---------- 읽기 ---------- */
  if(load('wakeprobe',0)){store('wakeprobe',0);store('wakebad',1)}
  const awake=async()=>{try{if(!lock&&!load('wakebad',0)){if(WV&&!load('wakeok',0)){store('wakeprobe',1);setTimeout(()=>{store('wakeprobe',0);store('wakeok',1)},4000)}const l=await navigator.wakeLock?.request('screen');if(!l)return;if(!on)return l.release();lock=l;l.addEventListener('release',()=>{if(lock===l)lock=null})}}catch{}},free=()=>{lock?.release().catch(()=>{});lock=null};
  const save=()=>{if(!X?.key||!X.units[u])return;const p=load('aloudpos',{});p[X.key]={n:X.units[u].n,i,t:Date.now(),...(X.vis?{at:X.vis.pos||0}:{})};store('aloudpos',Object.fromEntries(Object.entries(p).sort((a,b)=>b[1].t-a[1].t).slice(0,60)))};
  function mark(){
    box.querySelector('.on')?.classList.remove('on');const s=box.querySelector(`[data-i="${i}"]`);if(!s)return;s.classList.add('on');const a=s.getBoundingClientRect(),b=box.getBoundingClientRect(),g=Math.min(b.height*.3,160);
    if(a.top<b.top+20||a.bottom>b.bottom-g)box.scrollBy({top:a.top-b.top-Math.min(b.height*.22,120),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  }
  const textOf=async x=>{if(x.t==null&&x.load){x.p??=x.load().then(t=>x.t=t,e=>{x.p=null;throw e});await x.p}return x.t||''};
  // k번째 쪽을 화면에 놓는다. at이 -1이면 끝 문장
  async function turn(k,at=0){
    const me=X,g=++wait;if(!X||k<0||k>=X.units.length)return false;const x=X.units[k];
    if(!x.parts&&x.t==null){note(T(`${x.name}의 글자를 읽는 중…`,`Recognizing ${x.name}…`));try{await textOf(x)}catch(e){if(X===me&&g===wait){console.error(e);note(e?.message&&HG.test(e.message)?e.message:T('이 쪽의 글자를 읽지 못했습니다.','Could not read this page.'))}return false}if(X!==me||g!==wait)return false;note()}
    const s=O.side||'k',has=x.parts?.some(p=>s.includes(p.k)&&p.t.trim());L=x.parts?x.parts.filter(p=>s.includes(p.k)||!has&&X.fall).sort((a,b)=>a.k<b.k?-1:1).flatMap(p=>sentences(p.t,p.k,p.lang)):sentences(x.t);u=k;i=at<0?Math.max(0,L.length-1):Math.min(at,Math.max(0,L.length-1));
    const w=el('div');let p;for(const[n,q]of L.entries()){if(q.br||!p){p=el('p');const l=tongue(q);p.lang=l;w.append(p)}const z=el('span','',q.t);z.dataset.i=n;p.append(z,' ')}if(!L.length)w.append(el('p','',T('(이 쪽에는 읽을 글이 없습니다)','(no text on this page)')));
    box.replaceChildren(w);box.scrollTop=0;pg.textContent=(x.name||T(x.n+'쪽','p. '+x.n))+(X.units.length>1?` / ${X.units.length}`:'');paint();mark();const y=X.units[k+1];if(y?.load&&y.t==null&&on)textOf(y).catch(()=>{});return true;
  }
  /* ---------- 읽을 곳: 시작 문장과 끝 문장 ---------- */
  const after=(a,b)=>a.u>b.u||a.u===b.u&&a.i>b.i,here=()=>({u,i}),inR=p=>!R||!after(R.a,p)&&!(R.b&&after(p,R.b));
  function paint(){for(const z of box.querySelectorAll('span[data-i]'))z.classList.toggle('rg',!!R?.b&&inR({u,i:+z.dataset.i}))}
  function range(){
    if(!X||!L.length)return;if(on)stop();sets(false);mode='a';ask1();
  }
  const cancel=()=>btn(T('그만두기','Cancel'),()=>{mode='';note()}),now=()=>btn(T('노란 문장으로 정하기','Use the highlighted sentence'),()=>set());
  function ask1(){note(T('읽기 시작할 문장을 두드리세요. 다른 쪽은 "앞 쪽", "다음 쪽"으로 찾습니다.','Tap the sentence to start from. Use the page buttons to reach another page.'),el('br'),now(),...(R?.b?[btn(T('정한 곳 지우기','Clear range'),()=>{R=null;mode='';paint();note()})]:[]),cancel())}
  function set(){
    const s=here();if(mode==='a'){R={a:s,b:null};mode='';paint();mark();note(T('시작 문장을 정했습니다.','Start set.'),el('br'),btn(T('여기부터 읽기','Read from here'),()=>{R=null;note();play()}),btn(T('끝 문장도 정하기','Set the end too'),()=>{mode='b';note(T('어디까지 읽을지, 마지막 문장을 두드리세요.','Tap the last sentence to read.'),el('br'),now(),btn(T('이 쪽 끝까지','To the end of this page'),()=>{i=L.length-1;mark();set()}),cancel())}));return}
    if(after(R.a,s)){R={a:s,b:R.a}}else R.b=s;mode='';paint();note(T('읽을 곳을 정했습니다.','Range set.'));goto(R.a).then(ok=>ok&&play())
  }
  const goto=async p=>{if(p.u!==u&&!await turn(p.u,p.i))return false;i=p.i;mark();return true};
  function done(){const r=R;stop();goto(r.a);note(T('정한 곳까지 읽었습니다.','Reached the end of the range.'),el('br'),btn(T('다시 읽기','Read again'),()=>{note();goto(r.a).then(ok=>ok&&play())}),btn(T('이어서 계속 읽기','Continue past it'),()=>{R=null;note();goto(r.b).then(async ok=>{if(ok){paint();step(1)}})}),btn(T('정한 곳 지우기','Clear range'),()=>{R=null;paint();note()}))}

  function stop(){on=false;tok++;if(d?.open&&X?.units.length)step1(T('멈춰 있을 때','while paused'));hush();free();look();save()}
  async function play(){
    if(!X)return;mode='';const me=++tok;on=true;heard=false;lost={n:0,run:0};hush();look();
    if(SP&&!WV&&O.bad&&!O.badok&&O.eng!=='c'){stop();return note(T('기기 음성을 부르다 모아글방이 꺼진 일이 있습니다. 어떻게 읽을까요?','MoaReads has closed while starting the device voice. How should it read?'),el('br'),...(window.MOA_AI?[btn(T('클로드 음성으로 읽기','Read with the Claude voice'),()=>{O.badok=1;keep();note();play()})]:[]),btn(T('기기 음성으로 다시 해 보기','Try the device voice again'),()=>{O.bad=0;keep();note();play()}))}
    if(byClaude()){
      if(!cv){step1(T('클로드 음성 연결','connecting the Claude voice'));note(T('클로드 음성을 준비하는 중…','Preparing the Claude voice…'));const c=await claudeV();if(me!==tok)return;if(!c){stop();return note(WV||!SP?T('클로드 앱 안에서는 소리로 읽을 수 없습니다. 이 앱의 화면은 기기 음성도 클로드 음성도 내주지 않습니다. 크롬에서 열면 기기 음성으로 읽습니다. 크게 보기와 읽을 곳 정하기는 여기서도 됩니다.','Reading aloud does not work inside the Claude app: it offers neither the device voice nor the Claude voice here. Open this page in Chrome to use the device voice. Large text still works here.'):T('클로드 음성이 연결되지 않았습니다. 설정에서 기기 음성을 고를 수 있습니다.','The Claude voice is not available. You can choose the device voice in Settings.'))}note()}
      if(!O.okc){stop();return note((WV?T('이 앱 안에서는 기기 음성을 쓸 수 없어 클로드 음성으로 읽습니다. ','This app cannot use the device voice, so the Claude voice is used. '):O.bad?T('지난번에 기기 음성을 부르다 모아글방이 꺼져 클로드 음성으로 읽습니다. ','MoaReads closed last time while starting the device voice, so the Claude voice is used. '):'')+T('클로드 음성은 읽는 글을 클로드(Anthropic) 서버로 보냅니다.','The Claude voice sends the text being read to Claude (Anthropic).'),el('br'),btn(T('클로드 음성으로 읽기','Read with the Claude voice'),()=>{O.okc=1;keep();note();play()}))}
      awake();return sayC(me);
    }
    if(!dev()){stop();return note(T('이 브라우저에서는 소리로 읽을 수 없습니다. 크롬에서 여세요.','This browser cannot read aloud. Open MoaReads in Chrome.'))}
    touch();if(live)live.dev=1;step1(T('기기 목소리 목록 받기','listing the device voices'));awake();await new Promise(r=>setTimeout(r,120));
    for(let n=0;n<15&&me===tok&&!SP.getVoices().length;n++)await new Promise(r=>setTimeout(r,100));if(me===tok)say(me);
  }
  // 읽을 문장이 없으면 다음 쪽으로 넘긴다. 다 읽었거나 멈춰야 하면 false
  async function ready(me){
    if(R?.b&&after(here(),R.b)&&ran){ran=false;done();return false}
    while(me===tok&&!L[i]){let k=u+1;if(R?.b&&ran&&k>R.b.u){ran=false;done();return false}if(k>=X.units.length){stop();i=0;note(T('끝까지 읽었습니다.','Finished.')+(lost.n?T(` 음성이 없어 문장 ${lost.n}개를 건너뛰었습니다.`,` ${lost.n} skipped: no voice.`):''));return false}const ok=await turn(k,0);if(me!==tok)return false;if(!ok){stop();return false}}
    if(me!==tok)return false;ran=!!R?.b&&inR(here());return true;
  }
  let ran=false,lost={n:0,run:0}; // lost: 음성이 없어 건너뛴 문장
  // 클로드 음성: 여러 문장을 한 번에 넘기고, 읽기 시작한 문장을 따라 표시를 옮긴다
  let off;async function sayC(me){
    if(!await ready(me))return;mark();step1(T('클로드 음성으로 읽는 중','reading with the Claude voice'));const B=[];let n=0,j=i;for(;j<L.length&&B.length<40;j++){if(R?.b&&ran&&after({u,i:j},R.b))break;const C=speakable(L[j])[1],z=C.join(' ').length;if(B.length&&n+z>1500)break;n+=z;for(const t of C)B.push({text:t,id:String(j)})}
    if(B.length){try{off?.()}catch{}off=cv.onLine?.(e=>{if(me!==tok||e?.id==null)return;const k=+e.id;if(k>=0&&k!==i&&L[k]){i=k;mark();save()}});
      await halt;if(me!==tok)return;try{talk=true;await cv.speak(B,{rate:Math.min(1.5,Math.max(.7,O.rate))})}catch(e){
        if(me!==tok)return;console.error('tts',e?.code,e?.message);stop();const c=e?.code;if(c==='not_granted'||c==='unavailable'){cv=null;cvP=null}if(/stop|abort|cancel/.test(String(c)))return;
        return note(c==='rate_limited'?T('클로드 음성의 사용 한도에 닿았습니다. 잠시 뒤 읽기를 다시 누르세요.','The Claude voice limit was reached. Press Read again later.'):c==='not_granted'?T('클로드 음성이 허락되지 않았습니다. 읽기를 다시 누르면 다시 묻습니다.','The Claude voice was not allowed. Press Read to try again.'):c==='busy'?T('다른 음성 기능이 쓰이고 있습니다. 끝난 뒤 읽기를 다시 누르세요.','Another voice feature is in use. Press Read when it ends.'):T('클로드 음성으로 읽지 못했습니다. 읽기를 다시 누르세요.','The Claude voice failed. Press Read again.')+(c?` (${c})`:''))}}
    if(me!==tok)return;talk=false;i=j;save();sayC(me);
  }
  async function say(me){
    if(!await ready(me))return;mark();const[l,C]=speakable(L[i]),v=pick(l),V=voices(l);
    if(!v&&shunned(l)){const h=shunned(l),far1=V.find(far);stop();return note(T(`이 기기의 ${LN[l]||l} 음성(${h.name})은 부르다 모아글방이 꺼지는 일이 있어 저절로 쓰지 않습니다.`,`The ${LN[l]||l} voice on this device (${h.name}) is not used by itself because starting it can close MoaReads.`)+(far1?T(' 인터넷 음성은 읽는 글이 음성을 제공하는 회사로 전송됩니다.',' An online voice sends the text being read to the company that provides it.'):''),el('br'),...(far1?[btn(T('인터넷 음성 쓰기','Use an online voice'),()=>{O.voice[l]=far1.voiceURI;keep();note();play()})]:[]),...(window.MOA_AI?[btn(T('클로드 음성 쓰기','Use the Claude voice'),()=>{O.eng='c';keep();note();play()})]:[]),btn(T('그래도 이 음성으로','Use it anyway'),()=>{O.skip=O.skip.filter(x=>x!==h.voiceURI);O.risk=1;keep();note();play()}))}
    if(!v&&V.length&&!O.voice[l]){stop();return note(T(`이 기기에는 ${LN[l]||l} 음성이 들어 있지 않습니다. 인터넷 음성을 쓰면 읽는 글이 음성을 제공하는 회사로 전송됩니다. 기기 설정에서 음성을 받으면 기기 안에서 읽습니다.`,`This device has no built-in ${LN[l]||l} voice. An online voice sends the text being read to the company that provides it. You can also install a voice in your device settings.`),el('br'),btn(T('인터넷 음성 쓰기','Use an online voice'),()=>{O.voice[l]=V[0].voiceURI;keep();note();play()}))}
    if(live){live.dev=1;live.v=v?.voiceURI||''}
    let gone=false;for(const t of C){step1(T('기기 음성에 읽으라고 하기','asking the device voice to speak')+` (${v?.name||l})`);let r=await utter(t,l,v,me);if(me!==tok)return;if(r==='no'&&heard){try{SP.cancel()}catch{}await new Promise(k=>setTimeout(k,300));if(me!==tok)return;r=await utter(t,l,v,me);if(me!==tok)return}if(r==='skip'){gone=true;break}if(r==='no'){stop();return note(T('소리를 내지 못했습니다. 읽기를 다시 누르세요. 계속 안 되면 기기의 소리 크기와 "텍스트 음성 변환" 설정을 확인하세요.','No sound. Press Read again. If it keeps failing, check the volume and the text-to-speech settings of your device.'))}}
    // 음성이 없는 문장은 건너뛰되 알린다. 이 글의 말 자체를 읽지 못하면 멈춘다
    if(gone){lost.n++;lost.run++;if(lost.run>=3&&(!heard||l===docl)){i=Math.max(0,i-2);mark();stop();return note(T(`이 기기의 ${LN[l]||l} 음성을 쓸 수 없어 읽지 못합니다. 설정에서 다른 목소리를 고르거나, 기기에 음성을 설치하세요.`,`The ${LN[l]||l} voice on this device is not available. Choose another voice in Settings, or install one on your device.`))}
      note(T(`${LN[l]||l} 음성이 없어 문장 ${lost.n}개를 건너뛰었습니다.`,`Skipped ${lost.n} ${lost.n>1?'sentences':'sentence'}: no ${LN[l]||l} voice.`))}else lost.run=0;
    i++;if(i%5===0)save();say(me);
  }
  // 한 토막을 읽고 끝나면 돌아온다. 시작하지 않으면 'no'
  function utter(t,l,v,me){return new Promise(ok=>{
    const q=new SpeechSynthesisUtterance(t);window.__alq=q; // 놓아 두지 않으면 중간에 사라져 끝난 줄 모르는 브라우저가 있다
    q.lang=v?.lang||TAG[l]||l;if(v)q.voice=v;q.rate=O.rate;let done=false,began=0;const end=r=>{if(done)return;done=true;clearInterval(w);ok(r)},t0=Date.now();
    q.onstart=()=>{began=Date.now();heard=true;step1(T('기기 음성으로 읽는 중','reading with the device voice')+` (${v?.name||l})`)};q.onend=()=>end('ok');q.onerror=e=>end(/interrupted|canceled/.test(e.error)?'cut':e.error==='language-unavailable'||e.error==='voice-unavailable'?'skip':'no');
    const w=setInterval(()=>{if(me!==tok)return end('cut');if(!began&&Date.now()-t0>6000||began&&!SP.speaking&&!SP.pending&&Date.now()-began>1500)end(began?'ok':'no')},500);SP.speak(q)})}
  async function step(k){
    if(!X)return;const was=on;tok++;hush();if(i+k<0){if(!await turn(u-1,-1))i=0}else if(i+k>=L.length){if(!await turn(u+1,0))i=Math.max(0,L.length-1)}else i+=k;if(!X)return;mark();if(!mode&&(was||k))play();
  }
  async function jump(k){if(!X)return;const was=on;tok++;hush();const ok=await turn(k<0&&!u?0:u+k,0);if(!X)return;if(mode){if(ok)mode==='a'&&ask1();return}if(ok||was)play()}

  /* ---------- 화면에 보이는 곳 ---------- */
  const bare=t=>t.replace(/[\s|\u200b\u00ad]/g,''),same=(a,b)=>!a&&!b||!!a&&!!b&&a.m===b.m&&a.n===b.n&&a.h===b.h&&a.k===b.k&&(a.k>=0?Math.abs(a.f-b.f)<.25:Math.abs(a.p-b.p)<.02);
  // 화면의 첫 글이 든 문장을 찾는다. 찾지 못하면 그 쪽의 처음
  function spotAt(v){
    if(v.top)return[0,0];const K=X.units.map((x,k)=>[x,k]).filter(([x])=>x.s===v.s);if(!K.length){const k=X.units.findIndex(x=>x.s>=v.s);return k<0?null:[k,0]}
    let z='';const at=K.map(([x])=>{const n=z.length;z+=bare(x.t||'');return n});let c=-1;for(const t of v.t){c=A.near(z,t,v.off);if(c>=0)break}if(c<0)return[K[0][1],0];
    const j=at.findLastIndex(n=>n<=c),S=sentences(K[j][0].t);let n=at[j],k=0;for(;k<S.length-1;k++){n+=bare(S[k].t).length;if(n>c)break}return[K[j][1],k];
  }
  // 문단 안에서 화면에 보이는 첫 문장으로 간다. T: 원문과 번역문에서 화면에 보이는 첫 글
  function seek(T){for(const t of T){let z='';const at=L.map(y=>{const n=z.length;z+=bare(y.t);return n}),c=t?A.near(z,bare(t).slice(0,30),0):-1;if(c>=0){i=at.findLastIndex(n=>n<=c);mark();return}}}
  // 읽던 문장이 문서의 어디인지
  function spotNow(){const x=X.units[u];let off=0;for(const y of X.units.slice(0,u))if(y.s===x.s)off+=bare(y.t||'').length;for(const y of L.slice(0,i))off+=bare(y.t).length;return{n:x.n,s:x.s,off,t:bare(L.slice(i,i+4).map(y=>y.t).join('')).slice(0,30)}}

  /* ---------- 열기 ---------- */
  // 클로드 앱 속 화면에서 음성이 하나도 없으면 글을 꺼내지 않고 여는 법만 알린다
  let sd;async function noSound(o){
    if(!sd){sd=el('dialog');sd.id='alno';sd.style.cssText='max-width:min(92vw,460px);font-size:18px;line-height:1.6';document.body.append(sd)}
    const u=window.MOA_URL||'https://tvam260-maker.github.io/MoaKit/',c=el('p','',u);c.style.cssText='user-select:all;-webkit-user-select:all;overflow-wrap:anywhere;font-size:16px';const m=el('p','',T('클로드 앱 안에서는 소리로 읽을 수 없습니다. 아래 주소를 복사해 크롬의 주소창에 붙여 넣고 여세요. 크롬에서는 기기 음성으로 읽습니다.','Reading aloud does not work inside the Claude app. Copy this address, paste it into the address bar of Chrome, and open it there.'));m.style.fontSize='18px';
    const cp=btn(T('주소 복사','Copy address'),async()=>{let ok=false;try{await navigator.clipboard.writeText(u);ok=true}catch{const r=document.createRange();r.selectNodeContents(c);const g=getSelection();g.removeAllRanges();g.addRange(r);try{ok=document.execCommand('copy')}catch{}}cp.textContent=ok?T('복사했습니다','Copied'):T('위 주소를 길게 눌러 복사하세요','Hold the address to copy it')});
    sd.replaceChildren(m,c,cp,btn(T('소리 없이 큰 글자로 보기','Show large text without sound'),()=>{sd.close();open({...o,mute:1})}),btn(T('닫기','Close'),()=>sd.close()));sd.showModal();
  }
  async function open(o){
    if(!o.mute&&byClaude()&&!cv&&(WV||!SP)&&(noC||!await claudeV()))return noSound(o);
    // 단추를 누른 그 순간에 한 번 소리를 내 두어야 나중에 읽을 수 있는 브라우저가 있다
    if(!d)build();stop();R=null;mode='';ran=false;if(/Safari/.test(UA)&&!/Chrom|Android/.test(UA)&&!byClaude()&&dev())try{touch();const q=new SpeechSynthesisUtterance(' ');q.volume=0;SP.speak(q)}catch{}
X={units:[],...o,units:[]};const me=X;ti.textContent=o.name||'';pg.textContent='';box.replaceChildren();L=[];look();note(T('글을 읽는 중…','Reading the text…'));live={name:o.name||'',step:T('글 꺼내기','reading the text'),file:0};store('aloudlive',live);if(o.file&&o.file.size<2e8){const l=live;box1('readwrite',s=>s.put(o.file,'last')).then(()=>{l.file=1;if(live===l)store('aloudlive',l)}).catch(e=>console.error(e))}else box1('readwrite',s=>s.delete('last')).catch(()=>{});sets(false);if(!d.open)d.showModal();pl.focus({preventScroll:true});
    try{await Promise.all([mods(),table()]);const U=typeof o.units==='function'?await o.units(()=>X===me):o.units;if(X!==me)return;X.units=(U||[]).filter(x=>x.load||x.parts?.some(p=>p.t?.trim())||x.t?.trim());if(!X.units.length)throw Error('empty')}
    catch(e){if(X!==me)return;if(e?.message!=='empty')console.error(e);if(o.empty)return o.empty(me);return note(T('이 문서에는 읽을 글자가 없습니다.','There is no text to read here.'))}
    const all=X.units.slice(0,60).map(x=>x.t??(x.parts||[]).map(p=>p.t).join(' ')).join(' ').slice(0,20000),nl=all.replace(/[^\p{L}]/gu,'').length||1,smp=all.slice(0,6000).replace(/[\p{Script=Han}가-힣]/gu,'');if(smp.trim().length>40){const g=langOf(smp);latin=/^(en|de|fr|es)$/.test(g)?g:'en'}else latin='en';
    docl=(all.match(/[가-힣]/g)||[]).length/nl>.15?'ko':(all.match(/\p{Script=Han}/gu)||[]).length/nl>.4?'zh':nl<20?(en?'en':'ko'):latin;
    step1(T('화면에 글 놓기','showing the text'));note();const p=o.key&&load('aloudpos',{})[o.key],w=typeof o.at==='function'?o.at():o.at??0;let k=X.units.findIndex(x=>x.n>=w);if(k<0)k=0;let j=p&&p.n===X.units[k].n?p.i:0;
    // 문서는 화면에 보이는 곳부터 읽는다. 지난번에 닫은 뒤 화면을 옮기지 않았으면 읽던 문장부터 잇는다
    if(o.vis){const q=p&&'at'in p&&same(p.at,o.vis.pos)?X.units.findIndex(x=>x.n===p.n):-1,r=q>=0?[q,p.i]:spotAt(o.vis);if(r)[k,j]=r;else j=0}
    // 번역 대조: 보고 있는 문단에 번역이 없으면 번역이 없는 문단은 원문으로 읽는다
    const w1=X.units[k];X.fall=!!w1.parts&&!w1.parts.some(p=>(O.side||'k').includes(p.k)&&p.t.trim());
    if(await turn(k,j)&&X===me&&(o.top&&seek(o.top),1)){if(o.mute){look();return note(T('소리 없이 보는 중입니다.','Showing without sound.'))}if(!load('aloudtip',0)){store('aloudtip',1);note(T('글을 한 번 두드리면 멈추거나 계속하고, 두 번 두드리면 다음 문장, 길게 누르면 앞 문장입니다.','Tap the text once to pause or continue, twice for the next sentence, and hold for the previous one.'),el('br'),btn(T('알겠습니다','OK'),()=>note()));ms.className='tip'}play()}
  }
  window.moaAloud={open,close:()=>d?.close(),eum,get on(){return on}};

  /* ---------- 문서 메뉴 ---------- */
  const b=btn(T('소리로 읽기','Read aloud'),()=>doc());b.id='alb';b.hidden=true;$('read').before(b);
  const show=()=>{const s=A.state();b.hidden=!(s.text||s.kind==='pdf')};addEventListener('moadoc',()=>setTimeout(show,0));show();
  // 끊긴 낭독을 첫 화면에서 잇는다
  if(cut&&$('empty')){
    const w=el('div');w.id='alcut';w.style.cssText='grid-column:1/-1;order:-1;text-align:start;padding:14px;border-radius:12px;background:#24434f;color:#fff;font-size:16px;line-height:1.5';w.setAttribute('role','status');
    w.append(T(`소리로 읽기가 도중에 끊겼습니다: ${cut.name}`,`Reading aloud was interrupted: ${cut.name}`),el('br'));w.append(el('small','',cut.end==='load'?T('화면이 새로 열렸거나 닫혔습니다.','The page was reloaded or closed.'):T(`갑자기 꺼졌습니다. 꺼진 때: ${cut.step}`,`It closed unexpectedly, at: ${cut.step}`)));
    const r=el('div');r.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:8px';if(cut.file)r.append(btn(T('이어 읽기','Resume'),async()=>{const f=await box1('readonly',s=>s.get('last')).catch(()=>null);w.remove();if(!f)return;addEventListener('moadoc',function g(){if(b.hidden&&!A.state().key)return;removeEventListener('moadoc',g);setTimeout(()=>{const n=load('aloudpos',{})[A.state().key]?.n;if(n)A.go(n);setTimeout(()=>doc(n),200)},300)});S.open([f])}));
    r.append(btn(T('지우기','Dismiss'),()=>{w.remove();box1('readwrite',s=>s.delete('last')).catch(()=>{})}));w.append(r);$('empty').prepend(w);
  }
  function doc(from){
    const s=A.state(),f=S?.now;open({name:s.name,key:s.key,file:f,at:from||s.here,vis:from?null:A.visible?.(),onClose:(n,q)=>{if(!n||A.state().key!==s.key)return;if(!q){if(n!==A.state().here)A.go(n);return}A.reveal(q);const p=load('aloudpos',{});if(p[s.key]){p[s.key].at=A.visible()?.pos||0;store('aloudpos',p)}},
      units:async()=>{const L=await A.all(),n=L.reduce((a,x)=>a+x.t.replace(/\s/g,'').length,0);return s.kind==='pdf'&&n<Math.max(20,L.length*15)?[]:L.map(x=>({n:x.n,s:x.s??x.n,name:A.pn(x.n)||T(x.n+'쪽','p. '+x.n),t:x.t}))},
      empty:s.kind==='pdf'&&f?()=>scan(s,f):null});
  }
  // 글자 정보가 없는 PDF: 쪽마다 글자를 읽어 내며 낭독한다. 듣는 동안 다음 쪽을 미리 읽는다
  async function scan(s,f){
    let R;try{R=await import(at('pair-read.js'))}catch(e){console.error(e);return note(T('필요한 부분을 불러오지 못했습니다. 인터넷 연결을 확인하세요.','Could not load. Check your internet connection.'))}
    const c=el('select');c.setAttribute('aria-label',T('글자 종류','Script'));for(const k of['ke','en','kh','zs']){const o=el('option','',R.SCAN[k][0]);o.value=k;c.append(o)}c.value=load('aloudscan',en?'en':'ke');
    note(T('글자가 그림으로 들어 있는 문서입니다. 글자를 읽어 내며 낭독할 수 있습니다. 한 쪽에 몇 초씩 걸리고, 틀리게 읽는 곳이 있습니다.','The text of this file is an image. It can be recognized and read aloud page by page. Each page takes a few seconds and may contain errors.'),el('br'),c,btn(T('글자를 읽어 낭독','Recognize and read'),async()=>{
      const k=c.value;store('aloudscan',k);const h=await f.arrayBuffer().then(x=>R.pdfPages(x)).catch(e=>{console.error(e);note(T('이 문서를 열지 못했습니다.','Could not open this file.'));return null});if(!h)return;
      let q=Promise.resolve();open({name:s.name,key:s.key+':'+k,file:f,at:s.here,end:()=>h.close(),onClose:n=>{if(n&&A.state().key===s.key)A.go(n)},units:Array.from({length:h.N},(_,j)=>({n:j+1,name:T(j+1+'쪽','p. '+(j+1)),load:()=>q=q.catch(()=>{}).then(()=>h.read(j+1,k))}))})},'pick'));
  }
}
