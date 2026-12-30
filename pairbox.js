// 번역 대조 화면(pair.html)을 모아글방 위에 연다. 보관한 문서와 찍은 글을 넘겨주고, "자료 옮기기"에 대조 작업을 싣는다. 두 언어를 함께 담는다
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e};
const inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})();
if(!inWide&&window.moaShelf&&$('newnote')){
  const css=el('style');css.textContent=`#empty>:is(#pairb,#shotb){grid-column:auto;order:1;min-height:56px;border-radius:16px;font-size:15px;font-weight:500;padding:6px 10px;white-space:normal;line-height:1.3;word-break:keep-all}
#trdlg{width:100vw;height:100dvh;max-width:none;max-height:none;padding:0;border:0;border-radius:0;margin:0;overflow:hidden}#trdlg iframe{display:block;width:100%;height:100%;border:0}`;document.head.append(css);
  const b=el('button','',T('번역 대조','Compare translation'));b.type='button';b.id='pairb';$('newnote').after(b);
  const d=el('dialog');d.id='trdlg';d.setAttribute('closedby','none');d.setAttribute('aria-label',b.textContent);document.body.append(d);let f=null;
  const ready=()=>new Promise((ok,no)=>{const t0=Date.now(),t=setInterval(()=>{let a;try{a=f.contentWindow?.pairApi}catch{}if(a){clearInterval(t);ok(a)}else if(Date.now()-t0>20000){clearInterval(t);no(Error('time'))}},60)});
  async function open(side,file){if(!f){f=el('iframe');f.title=b.textContent;f.src=new URL('pair.html',document.baseURI).href;d.append(f)}if(!d.open)d.showModal();dispatchEvent(new Event('click'));try{const a=await ready();watch();a.shown();if(file)a.set(side,file);f.contentWindow.focus()}catch(e){console.error(e);f.remove();f=null;d.close()}}
  b.addEventListener('click',()=>open());d.addEventListener('close',()=>dispatchEvent(new Event('click')));d.addEventListener('cancel',e=>{e.preventDefault();window.moaPair.back()});
  // 뒤로 가기는 app.js가 기록으로 맡는다. 창이 스스로 닫히지 않게 했으므로(closedby) Esc는 여기서 받는다
  if('closedBy'in d)d.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();window.moaPair.back()}});
  // 이 화면 안에서 단계가 바뀌면 app.js에 알려 뒤로 갈 기록을 맞춘다
  let seen=null;const tell=()=>dispatchEvent(new Event('click')),watch=()=>{const w=f.contentWindow;if(seen===w.document)return;seen=w.document;w.addEventListener('click',tell);new w.MutationObserver(tell).observe(w.document.body,{subtree:true,attributes:true,attributeFilter:['hidden','open']})};
  // 저장한 작업: 대조 화면과 같은 저장소를 쓴다
  const db=()=>new Promise((ok,no)=>{const r=indexedDB.open('moa-pair',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const kv=async(mode,g)=>{const x=await db();try{return await new Promise((ok,no)=>{const t=x.transaction('kv',mode),q=g(t.objectStore('kv'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})}finally{x.close()}};
  const works=async()=>{const o=[];for(const k of await kv('readonly',s=>s.getAllKeys()))if(String(k).startsWith('p:')){const p=await kv('readonly',s=>s.get(k));if(p)o.push(p)}return o};
  // 클로드에게 묻기. 연결은 이 창에서 만든 설정만 받으므로(틀 안에서 만든 객체와 AbortSignal은 거절된다) 여기서 새로 만들어 보낸다
  let smp;const sampler=()=>smp??=(async()=>{try{return await window.claude?.use?.('sample')||null}catch{return null}})().then(x=>{if(!x)smp=null;return x});
  async function askClaude(kind,text,o,on){
    const f=await sampler();if(!f)throw{code:'capability_disabled',message:'no sample'};const c=new AbortController(),opt={signal:c.signal};if(o.tier)opt.modelTier=String(o.tier);if(o.fresh)opt.cache=false;
    on.stop=()=>c.abort();if(on.text)opt.onText=u=>{on.text(String(u.text))};
    try{const r=kind==='json'?await f.json(String(text),opt):await f(String(text),opt);return JSON.stringify(kind==='json'?r:{text:r.text,truncated:!!r.truncated})}catch(e){console.error('sample',e?.code,e?.message);throw{code:String(e?.code||'upstream_error'),message:String(e?.message||''),reason:e?.reason,text:e?.text}}
  }
  // 파일 저장도 이 창의 Blob과 객체로 부른다. 저장 창구가 없으면 false
  const saveFile=async(name,b)=>{let d=null;try{d=await Promise.race([window.claude?.use?.('downloads'),new Promise(k=>setTimeout(k,9000))])}catch{}if(!d)return false;await d.save({filename:String(name),data:new Blob([b],{type:b.type})});return true};
  window.moaPair={sampler,ask:askClaude,save:saveFile,open,close:()=>d.close(),home(){d.close();if(window.moa?.state().key)$('home').click()},
    // 뒤로 가기: 겹친 창, 대조 화면, 첫 화면의 차례로 하나씩 닫는다
    deep(){try{return f.contentWindow.pairApi.deep()}catch{return 0}},
    back(){try{if(f.contentWindow.pairApi.back())return}catch(e){console.error(e)}d.close()},count:async()=>(await works()).length,
    async dump(){const list=[],files=[];for(const p of await works()){const x=p.docx?await kv('readonly',s=>s.get('d:'+p.id)):null,z=x&&`pair/${list.length+1}.docx`;if(x)files.push([z,new Blob([x])]);list.push({p,z})}return{list,files}},
    async load(L,z){let n=0,same=0;const W=await works();for(const o of Array.isArray(L)?L:[]){const p=o?.p;if(!p||typeof p.id!=='string'||!/^[\w.-]{1,60}$/.test(p.id)||!p.S||typeof p.S!=='object'||!['rows','memos','ord','eord'].every(k=>Array.isArray(p[k]))||!p.off)continue;
      const y=W.find(w=>w.id===p.id);
      // 이 기기의 작업은 덮어쓰지 않는다. 가져온 쪽이 더 새것이면 따로 둔다. 번호를 때에서 만들므로 같은 파일을 두 번 가져와도 하나만 생긴다
      if(y){const c=(p.id+'.'+(+p.at||0).toString(36)).slice(-60);if(!(p.at>y.at)||W.some(w=>w.id===c)){same++;continue}p.id=c;p.name=(p.name||'')+T(' (가져온 것)',' (imported)')}
      if(o.z)await z.get(o.z).then(b=>kv('readwrite',s=>s.put(b,'d:'+p.id))).catch(e=>{console.error(e);p.docx=false});await kv('readwrite',s=>s.put(p,'p:'+p.id));n++}return{n,same}}};
}
