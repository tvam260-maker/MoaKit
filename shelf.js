// 보관한 문서 전체 검색. 보관한 사본의 글자를 문서마다 한 번 읽어 이 브라우저 안(txt:문서번호)에 두고, 그 글자에서 찾는다.
// 읽어 둔 글자는 사본에서 언제든 다시 만들 수 있으므로 "자료 옮기기"에는 담지 않는다. 이 파일은 아무 데도 전송하지 않는다. 두 언어를 함께 담는다.
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,A=window.moaShelf,inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})();
const el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e};
const f0=n=>n.toLocaleString(en?'en-US':'ko-KR'),VER=1,FEW=3,MAX=200; // VER: 글자를 읽는 방식이 바뀌면 올린다. 옛것은 다시 읽는다
const mem=new Map(); // 문서번호 → {v, pages, err?}

if(!inWide&&A&&$('dbox')){
  const css=el('style');css.textContent=`#sfw{display:flex;gap:8px;margin:0 0 8px}#sfq{flex:1;min-width:0;width:100%;height:44px;font:inherit;font-size:16px;padding-left:12px;padding-right:12px;border:1px solid var(--line);border-radius:var(--r);background:var(--bg);color:var(--ink)}#sfw button{flex:none}
#sfs{margin:0 0 8px;font-size:14px;line-height:1.5;color:var(--sub);word-break:keep-all;overflow-wrap:anywhere}#sfr h3{margin:14px 0 6px;font-size:15px;font-weight:600;line-height:1.4;overflow-wrap:anywhere}#sfr h3 small{font-weight:400;color:var(--sub)}
#dbox #sfr .dgo{white-space:normal;font-weight:400;font-size:15px;line-height:1.5}#sfr .dgo small{display:block}#sfr mark{background:none;color:var(--sky);font-weight:700}`;document.head.append(css);
  const w=el('div');w.id='sfw';w.setAttribute('role','search');
  const q=el('textarea','one');Object.assign(q,{id:'sfq',rows:1,wrap:'off',autocomplete:'off',spellcheck:false,placeholder:T('보관한 문서에서 찾기','Search kept documents')});q.setAttribute('autocapitalize','off');q.setAttribute('aria-label',q.placeholder);
  const x=el('button','',T('지우기','Clear'));x.type='button';x.id='sfx';x.hidden=true;w.append(q,x);
  const s=el('p');s.id='sfs';s.hidden=true;s.setAttribute('role','status');const r=el('div');r.id='sfr';r.hidden=true;$('dlist').before(w,s,r);
  let run=0,wait=0,chain=Promise.resolve();

  // 문서 하나의 글자. 여러 문서를 한꺼번에 읽으면 폰의 메모리가 모자랄 수 있어 차례로 읽는다
  const textOf=id=>chain=chain.catch(()=>{}).then(async()=>{
    let t=mem.get(id)||await A.idb('txt:'+id).catch(()=>null);
    if(t?.v!==VER){try{t={v:VER,...await A.read(id)}}catch(e){console.error(e);return{err:e?.message==='cancel'?'pw':'fail'}} // 실패는 저장하지 않고 다음에 다시 해 본다
      if(!A.docs.some(d=>d.id===id))return t;await A.idb('txt:'+id,t).catch(()=>{});if(!A.docs.some(d=>d.id===id))await A.idb('txt:'+id,null).catch(()=>{})}
    mem.set(id,t);return t});
  // 찾기: 원본 화면의 검색과 같은 규칙(띄어쓰기·대소문자 무시, 문단 안에서만)으로 세어 그 쪽의 몇 번째인지 함께 남긴다
  function scan(t,z){
    const out=[];let n=0;
    for(const[no,name,L]of t.pages){let k=0;for(const p of L){const S=p.s??=A.squeeze([p[0]]);
      for(let i=S.s.indexOf(z);i>=0;i=S.s.indexOf(z,i+z.length),k++){if(p[1])continue;n++;if(out.length<MAX)out.push({no,name,k,t:p[0],a:S.m[i*2+1],b:S.m[(i+z.length-1)*2+1]+1})}}}
    return{out,n};
  }
  const tidy=t=>t.replace(/\s+/g,' ');
  function item(d,h,word,pages){
    const li=el('li'),b=el('button','dgo'),m=el('mark','',tidy(h.t.slice(h.a,h.b))),c=el('span');b.type='button';
    c.append((h.a>30?'…':'')+tidy(h.t.slice(Math.max(0,h.a-30),h.a)),m,tidy(h.t.slice(h.b,h.b+60))+(h.t.length>h.b+60?'…':''));
    if(h.name||pages>1)b.append(el('small','',h.name||T(h.no+'쪽','Page '+h.no)));b.append(c);
    b.addEventListener('click',()=>A.open(d.id,word,h.no,h.k).catch(e=>console.error(e)));li.append(b);return li;
  }
  function group(d,g,word,pages){
    const box=el('section'),h=el('h3','',d.name+' '),ul=el('ul');h.append(el('small','',T(`${f0(g.n)}곳`,f0(g.n))));ul.append(...g.out.slice(0,FEW).map(y=>item(d,y,word,pages)));box.append(h,ul);
    if(g.out.length>FEW){const li=el('li'),b=el('button','dgo',g.n>MAX?T(`앞의 ${MAX}곳 보기`,`Show the first ${MAX}`):T(`나머지 ${f0(g.n-FEW)}곳 보기`,`Show ${f0(g.n-FEW)} more`));b.type='button';b.addEventListener('click',()=>{li.replaceWith(...g.out.slice(FEW).map(y=>item(d,y,word,pages)));ul.children[FEW]?.firstChild.focus()});li.append(b);ul.append(li)}
    return box;
  }
  async function find(){
    clearTimeout(wait);const me=++run,word=q.value.trim(),z=A.squeeze([word]).s,on=!!z;
    x.hidden=!q.value;s.hidden=r.hidden=!on;$('dlist').hidden=on;r.replaceChildren();if(!on)return;
    const D=[...A.docs].sort((a,b)=>b.t-a.t),bad={none:[],pw:[],fail:[]};let hit=0,sum=0;
    for(const[i,d]of D.entries()){
      if(!mem.has(d.id))s.textContent=T(`문서를 읽는 중… ${i+1}/${D.length}`,`Reading documents… ${i+1}/${D.length}`);
      const t=await textOf(d.id);if(me!==run)return;
      if(t.err){bad[t.err].push(d.name);continue}if(!t.pages.some(p=>p[2].length)){bad.none.push(d.name);continue}
      const g=scan(t,z);if(g.n){hit++;sum+=g.n;r.append(group(d,g,word,t.pages.length))}
    }
    const names=l=>l.slice(0,3).join(', ')+(l.length>3?T(` 외 ${l.length-3}개`,` and ${l.length-3} more`):'');
    s.textContent=[sum?T(`문서 ${f0(hit)}개에서 ${f0(sum)}곳을 찾았습니다.`,`${f0(sum)} found in ${f0(hit)} document${hit>1?'s':''}.`):T('찾지 못했습니다.','No results.'),
      bad.none.length&&T(`글자 정보가 없어 찾지 못한 문서: ${names(bad.none)}.`,`No text to search: ${names(bad.none)}.`),bad.pw.length&&T(`암호가 있어 찾지 못한 문서: ${names(bad.pw)}.`,`Password-protected: ${names(bad.pw)}.`),bad.fail.length&&T(`읽지 못한 문서: ${names(bad.fail)}.`,`Could not be read: ${names(bad.fail)}.`)].filter(Boolean).join(' ');
  }
  q.addEventListener('input',()=>{if(/\n/.test(q.value))q.value=q.value.replace(/\s*\n\s*/g,' ');x.hidden=!q.value;clearTimeout(wait);wait=setTimeout(find,350)});
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();find()}else if(e.key==='Escape'&&q.value){e.stopPropagation();x.click()}});
  x.addEventListener('click',()=>{q.value='';find();q.focus()});
  // 보관한 문서가 늘거나 줄면 지운 것은 잊고, 찾던 중이면 다시 찾는다
  let ids='';new MutationObserver(()=>{const l=A.docs.map(d=>d.id).sort().join();if(l===ids)return;ids=l;for(const k of mem.keys())if(!A.docs.some(d=>d.id===k))mem.delete(k);if(q.value.trim())find()}).observe($('dlist'),{childList:true});
}
