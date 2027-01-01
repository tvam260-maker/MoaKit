// 저장한 자료 지키기: 브라우저에 자료를 저절로 지우지 말라고 요청하고, 오래 내보내지 않았으면 알린다. 두 언어를 함께 담는다
const $=i=>document.getElementById(i),T=(k,e)=>window.UILANG==='en'?e:k,A=window.moaShelf,DAY=864e5;
const el=(n,t)=>{const e=document.createElement(n);if(t!=null)e.textContent=t;return e},btn=(t,f,c)=>{const b=el('button',t);b.type='button';if(c)b.className=c;b.addEventListener('click',f);return b};
const get=k=>{try{return+localStorage.getItem(k)||0}catch{return 0}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})(),S=navigator.storage;
if(!inWide&&A&&$('move')&&$('vdlg')){
  // 다시 만들기 어려운 자료의 수. 읽던 위치는 세지 않는다
  async function count(){
    let marks=0;try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('mark:')){const v=JSON.parse(localStorage.getItem(k)||'[]');if(Array.isArray(v))marks+=v.length}}}catch(e){console.error(e)}
    const n=async k=>{try{const v=await A.idb(k);return Array.isArray(v)?v.length:0}catch{return 0}};
    return{marks,notes:await n('notes'),docs:await n('docs'),tunes:await n('tunes'),pairs:await window.moaPair?.count().catch(()=>0)||0};
  }
  const sum=o=>Object.values(o).reduce((a,b)=>a+b,0),safe=async()=>{try{return await S.persisted()}catch{return null}};
  // 파이어폭스는 요청하면 묻는 창을 띄우므로 이용자가 단추를 누를 때만 요청한다. 다른 브라우저는 묻지 않고 스스로 정한다
  const quiet=!/Firefox/.test(navigator.userAgent);let asked=false;
  async function protect(){if(asked||!quiet||!S?.persist||!sum(await count()))return;asked=true;if(!await safe())await S.persist().catch(()=>{})}

  /* ---------- 자료 옮기기 창: 지금 지켜지고 있는지 ---------- */
  const p=el('p');p.id='gst';p.style.marginTop='10px';p.setAttribute('role','status');const on=btn(T('저장 보호 켜기','Turn on storage protection'),async()=>{let ok=false;try{ok=await S.persist()}catch{}await state();if(!ok)p.textContent+=T(' 브라우저가 이번에는 허락하지 않았습니다.',' The browser did not allow it this time.')});on.id='gon';on.hidden=true;$('vsum').after(p,on);
  async function state(){
    const s=S?.persist?await safe():null;on.hidden=s!==false;
    p.textContent=s?T('저장 보호: 켜짐. 저장 공간이 모자라도 브라우저가 이 자료를 저절로 지우지 않습니다. 사이트 데이터를 지우거나 앱을 삭제하면 사라집니다.','Storage protection: on. The browser will not delete this data by itself when space runs low. Clearing site data or removing the app still deletes it.')
      :s===false?T('저장 보호: 꺼짐. 저장 공간이 모자라면 브라우저가 자료를 지울 수 있습니다. 앱으로 설치하면 대개 켜집니다. 가끔 내보내 두십시오.','Storage protection: off. The browser may delete this data when space runs low. Installing the app usually turns it on. Export now and then.')
      :T('이 브라우저에서는 저장 보호를 알 수 없습니다. 가끔 내보내 두십시오.','This browser does not report storage protection. Export now and then.');
    const t=get('bkt');if(t)p.textContent+=T(` 마지막으로 내보낸 날: ${new Date(t).toLocaleDateString('ko-KR')}`,` Last export: ${new Date(t).toLocaleDateString('en-US')}`);
  }
  $('move').addEventListener('click',state);

  /* ---------- 내보내는 파일에 담기지 않는 것: 기기나 주소를 옮기기 전에 알린다 ---------- */
  const gl=el('p');gl.id='gleft';gl.hidden=true;gl.style.marginTop='10px';gl.setAttribute('role','status');$('vsum').after(gl);
  async function leftOut(){
    const shot=await A.idb('shot').catch(()=>null),rec=await A.idb('rec').catch(()=>null),s=Array.isArray(shot?.L)?shot.L.length:0,r=rec?.n>0?1:0,L=[];
    let q=0;try{for(let i=0;i<localStorage.length;i++)if(localStorage.key(i).startsWith('ask:'))q++}catch(e){console.error(e)}
    if(s)L.push(T(`텍스트 찍기 ${s}장`,`${s} captured page${s>1?'s':''}`));if(r)L.push(T('마치지 못한 녹음 1개','1 unfinished recording'));if(q)L.push(T(`문답이 있는 문서 ${q}개`,`Q&A for ${q} document${q>1?'s':''}`));
    gl.hidden=!L.length;gl.textContent=L.length?T(`내보내는 파일에 담기지 않는 것: ${L.join(', ')}. 기기나 주소를 옮기기 전에 따로 저장하십시오.`,`Not included in the exported file: ${L.join(', ')}. Save these separately before you move to another device or address.`):'';
  }
  $('move').addEventListener('click',()=>leftOut().catch(e=>console.error(e)));

  /* ---------- 내보낸 때를 기억한다: 받기나 공유가 끝난 뒤에만 적는다(취소하면 적지 않는다) ---------- */
  let made=false;$('vout').addEventListener('click',()=>made=true);addEventListener('moasaved',e=>{if(made&&/^(모아글방_자료_|MoaReads|모아킷_자료_|MoaKit)/i.test(e.detail)){made=false;set('bkt',Date.now());$('gnote')?.remove()}});

  /* ---------- 첫 화면 알림: 자료가 있고 30일 넘게 내보내지 않았을 때 ---------- */
  async function remind(){
    if($('empty').hidden||$('gnote'))return;const c=await count(),n=sum(c);if(!n)return;
    if(!get('bk0'))set('bk0',Date.now());const from=Math.max(get('bk0'),get('bkt'),get('bkl'));if(Date.now()-from<30*DAY||$('gnote'))return;
    const L=[[c.docs,T('보관한 문서','kept documents')],[c.marks,T('주목 표시','highlights')],[c.notes,T('쓰던 글','notes')],[c.pairs,T('번역 대조','comparisons')],[c.tunes,T('보관한 오디오·동영상','kept audio and video')]].filter(x=>x[0]).map(([k,t])=>T(`${t} ${k}개`,`${k} ${t}`)).join(', ');
    const w=el('div');w.id='gnote';w.setAttribute('role','status');w.style.cssText='grid-column:1/-1;margin-top:14px;text-align:start;padding:14px;border-radius:12px;background:var(--bar);font-size:15px;line-height:1.6';
    const d=Math.floor((Date.now()-Math.max(get('bk0'),get('bkt')))/DAY),r=el('div');r.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:8px';
    w.append(T(`${get('bkt')?`내보낸 지 ${d}일이 지났습니다.`:'아직 자료를 내보낸 적이 없습니다.'} 이 기기에만 있는 자료: ${L}. 파일로 받아 두면 기기를 잃거나 브라우저 자료가 지워져도 되살릴 수 있습니다.`,`${get('bkt')?`Your last export was ${d} days ago.`:'You have not exported your data yet.'} Only on this device: ${L}. Keep a file so you can restore it if the device or browser data is lost.`),r);
    r.append(btn(T('자료 내보내기','Export my data'),()=>$('move').click()),btn(T('한 달 뒤에 알림','Remind me in a month'),()=>{set('bkl',Date.now());w.remove()}));$('empty').querySelector('.tag')?.after(w);
  }
  const tick=()=>{protect().catch(e=>console.error(e));remind().catch(e=>console.error(e))};setTimeout(tick,1200);addEventListener('moadoc',()=>setTimeout(tick,600));document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
  window.moaGuard={count,safe};
}
// 첫 화면의 "안내와 유의사항": 긴 안내는 여기에 모으고 첫 화면에는 한 문장만 둔다
$('about')?.addEventListener('click',()=>$('adlg').showModal());$('adx')?.addEventListener('click',()=>$('adlg').close());
