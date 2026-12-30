// 보고 있는 것을 기기의 폴더에 저장한다. 이용자가 위치를 한 번 고르면 그 안에 moa 폴더를 만들고, 다음부터는 묻지 않고 거기에 저장한다. 두 언어를 함께 담는다
// 폴더에 쓸 수 없는 브라우저(아이폰, 파이어폭스)와 클로드에서 연 화면에서는 저장 창을 띄워 파일로 받게 한다
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,el=(n,t)=>{const e=document.createElement(n);if(t!=null)e.textContent=t;return e},btn=(i,t,c)=>{const b=el('button',t);b.type='button';b.id=i;if(c)b.className=c;return b};
const A=window.moaShelf,S=window.moaSave,K=window.moaMark,inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})();
const can=(()=>{try{return'showDirectoryPicker'in window&&top===self}catch{return false}})(),SUB='moa',KEY='saveto';
class Stop extends Error{} // 이용자에게 그대로 보일 까닭
const clean=n=>n.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().replace(/^\.+/,'').replace(/[. ]+$/,'')||T('파일','File');
const cut=n=>{const m=/^(.*?)(\.[^.]{1,8})?$/s.exec(clean(n));return[(m[1]||T('파일','File')).slice(0,120),m[2]||'']};

if(!inWide&&A&&S&&K&&$('find')&&$('fdlg')){
  let root=null;const ready=can?A.idb(KEY).then(h=>{root=h||null}).catch(e=>console.error(e)):Promise.resolve(); // root: 이용자가 고른 위치. 미리 읽어 두어야 누른 뒤 곧바로 허락을 물을 수 있다

  /* ---------- 위치 고르기 ---------- */
  const d=el('dialog');d.id='dirdlg';d.setAttribute('aria-labelledby','dirh');const h=el('h2',T('저장할 위치','Where to save')),t1=el('p'),t2=el('p'),go=btn('dirgo',T('위치 고르기','Choose a location'),'pick'),no=btn('dirno',T('닫기','Close'));h.id='dirh';t2.id='dirmsg';t2.setAttribute('role','status');t2.style.cssText='margin-top:8px;font-weight:600';
  t1.textContent=/Android/i.test(navigator.userAgent)
    ?T('고른 위치 안에 moa 폴더를 만들고 거기에 저장합니다. Documents 같은 폴더로 들어가 "이 폴더 사용"을 누르고, 묻는 창이 나오면 허용하십시오. 저장공간의 맨 위와 Download 폴더는 안드로이드가 막습니다. 위치는 다음부터 묻지 않습니다.','MoaReads makes a folder named moa in the place you choose and saves there. Go into a folder such as Documents, tap "Use this folder" and allow access. Android blocks the top of the storage and the Download folder. You only choose once.')
    :T('고른 위치 안에 moa 폴더를 만들고 거기에 저장합니다. 문서 폴더 안의 폴더처럼 찾기 쉬운 곳을 고르고, 묻는 창이 나오면 허용하십시오. 위치는 다음부터 묻지 않습니다.','MoaReads makes a folder named moa in the place you choose and saves there. Pick a place that is easy to find and allow access. You only choose once.');
  d.append(h,t1,t2,go,no);document.body.append(d);let done=null;
  const ask=why=>new Promise(ok=>{done=ok;t2.textContent=why||'';d.showModal()});
  no.addEventListener('click',()=>d.close());d.addEventListener('close',()=>{const f=done;done=null;f?.(null)});
  go.addEventListener('click',async()=>{
    go.disabled=true;t2.textContent='';
    try{const p=await showDirectoryPicker({id:'moa',mode:'readwrite',startIn:'documents'});
      if(await p.queryPermission?.({mode:'readwrite'})==='denied'||await p.queryPermission?.({mode:'readwrite'})==='prompt'&&await p.requestPermission({mode:'readwrite'})!=='granted')throw new Stop(T('이 폴더에 저장하도록 허용해야 합니다.','Allow saving to this folder to continue.'));
      await inside(p); // 만들 수 있는 곳인지 먼저 본다
      root=p;await A.idb(KEY,p).catch(e=>console.error(e)); // 기억하지 못해도 이번에는 저장한다
      const f=done;done=null;d.close();f?.(p)}
    catch(e){if(e?.name!=='AbortError')console.error(e);t2.textContent=e instanceof Stop?e.message:e?.name==='AbortError'?T('위치를 고르지 않았습니다.','No location was chosen.'):T('이 위치에는 폴더를 만들 수 없습니다. 다른 폴더를 고르십시오.','A folder cannot be made here. Choose another place.')}
    go.disabled=false;
  });
  const inside=p=>p.name.toLowerCase()===SUB?p:p.getDirectoryHandle(SUB,{create:true});
  // 저장할 폴더. 기억한 곳을 쓰지 못하면 까닭을 알리고 다시 고르게 한다. 이용자가 그만두면 null
  async function folder(){
    await ready;let why='';
    if(root){try{const o={mode:'readwrite'};if(await root.queryPermission?.(o)==='granted'||!root.queryPermission||await root.requestPermission(o)==='granted')return await inside(root);why=T('지난번 폴더에 저장하도록 허용되지 않았습니다. 다시 허용하거나 다른 위치를 고르십시오.','Access to the last folder was not allowed. Allow it or choose another place.')}
      catch(e){console.error(e);why=T('지난번 폴더를 찾지 못했습니다. 옮겨졌거나 지워졌을 수 있습니다. 위치를 다시 고르십시오.','The last folder could not be found. It may have been moved or deleted. Choose a place again.')}}
    const p=await ask(why);return p?inside(p):null;
  }

  /* ---------- 저장 ---------- */
  const has=async(dir,n)=>{try{return await dir.getFileHandle(n)}catch(e){if(e?.name==='NotFoundError')return null;if(e?.name==='TypeMismatchError')return true;throw e}};
  async function same(a,b){if(a.size!==b.size)return false;for(let p=0;p<a.size;p+=4<<20){const[x,y]=await Promise.all([a,b].map(f=>f.slice(p,p+(4<<20)).arrayBuffer().then(v=>new Uint8Array(v))));for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false}return true}
  // 파일 하나. 같은 이름이 있으면 덮어쓰지 않고 번호를 붙인다. 내용까지 같으면 다시 만들지 않는다. 다 적힌 것을 확인하고 끝낸다
  async function put(dir,f){
    const[a,x]=cut(f.name);let n=a+x;
    for(let i=2;;i++){const o=await has(dir,n);if(!o)break;if(o!==true&&await same(f,await o.getFile()))return{n,old:true};n=`${a} (${i})${x}`}
    const o=await dir.getFileHandle(n,{create:true});let w;
    try{w=await o.createWritable();await w.write(f);await w.close()}catch(e){await w?.abort().catch(()=>{});await dir.removeEntry(n).catch(()=>{});throw e}
    const z=(await o.getFile()).size;if(z!==f.size)throw new Stop(T(`"${n}"이(가) 끝까지 저장되지 않았습니다(${z}/${f.size}바이트). 원본을 지우지 마십시오.`,`"${n}" was not saved completely (${z} of ${f.size} bytes). Keep your original.`));
    return{n,old:false};
  }
  const alone=async f=>{try{await navigator.locks.query()}catch{return f()}return navigator.locks.request('moakit-folder',f)}; // 두 창이 같은 이름을 함께 고르지 않게 한다
  const save=(dir,L)=>alone(async()=>{
    if(L.length===1){const r=await put(dir,L[0]);return r.old?T(`같은 파일이 이미 moa 폴더에 있습니다: ${r.n}`,`The same file is already in the moa folder: ${r.n}`):T(`moa 폴더에 저장했습니다: ${r.n}`,`Saved in the moa folder: ${r.n}`)}
    const a=cut(L[0].from||cut(L[0].name)[0])[0];let n=a;for(let i=2;;i++){try{await dir.getDirectoryHandle(n)}catch(e){if(e?.name==='NotFoundError')break;if(e?.name!=='TypeMismatchError')throw e}n=`${a} (${i})`}
    const sub=await dir.getDirectoryHandle(n,{create:true});let k=0;
    try{for(const f of L){await put(sub,f);k++}}catch(e){if(e instanceof Stop||!k)throw e;console.error(e);throw new Stop(T(`${L.length}개 가운데 ${k}개만 저장했습니다. 저장 공간을 확인하십시오.`,`Only ${k} of ${L.length} files were saved. Check the free space.`))}
    return T(`moa 폴더 안의 "${n}"에 ${k}개를 저장했습니다.`,`Saved ${k} files in "${n}" in the moa folder.`)});
  const why=e=>e instanceof Stop?e.message:e?.name==='QuotaExceededError'?T('저장 공간이 모자라 저장하지 못했습니다.','There is not enough space to save.'):e?.name==='NotReadableError'||e?.name==='NotFoundError'?T('파일을 읽지 못했습니다. 파일을 다시 열고 저장하십시오.','The file could not be read. Open it again, then save.'):T('moa 폴더에 저장하지 못했습니다. 다시 시도하십시오.','Could not save in the moa folder. Try again.');

  // 보고 있는 것
  const b=btn('dsave',can?T('폴더에 저장','Save to folder'):T('파일로 저장','Save as file'));b.hidden=true;$('find').after(b);let busy=false;
  const show=()=>{const L=S.files;b.hidden=!L.length||!can&&L.length>1};addEventListener('moadoc',()=>setTimeout(show)); // 알림이 온 뒤에 source가 정해진다
  b.addEventListener('click',async()=>{
    const L=S.files;if(!L.length||busy)return;busy=true;b.disabled=true;
    try{if(!can){const[a,x]=cut(L[0].name);return void await K.offer({blob:L[0],ext:x.slice(1)||'bin',only:true},a,T('보고 있는 파일의 사본을 저장합니다.','Saves a copy of the file you are viewing.'))}
      const dir=await folder();if(!dir)return;S.say(T('저장하는 중…','Saving…'),true);S.say(await save(dir,L),'long')}
    catch(e){console.error(e);S.say(why(e))}finally{busy=false;b.disabled=false}
  });
  // 저장 창: 새 글, 고친 문서, 바꾼 문서, 자료 내보내기
  if(can){
    const f=btn('fdir',T('moa 폴더에 저장','Save in the moa folder'));$('fdown').before(f);
    f.addEventListener('click',async()=>{if(f.disabled)return;f.disabled=true;try{const dir=await folder();if(dir)await S.act(async x=>{let m;try{m=await save(dir,[x])}catch(e){console.error(e);$('fmsg').textContent=why(e);return}S.done(x.name);$('fmsg').textContent=m})}catch(e){console.error(e);$('fmsg').textContent=why(e)}finally{f.disabled=false}});
    // 자료 옮기기 창: 지금 위치와 바꾸기
    const p=el('p'),c=btn('dirset');p.id='dirnow';p.style.marginTop='10px';$('vx').before(p,c);
    const now=()=>{p.textContent=root?T(`파일을 저장하는 폴더: ${root.name.toLowerCase()===SUB?SUB:root.name+' › '+SUB}`,`Files are saved in: ${root.name.toLowerCase()===SUB?SUB:root.name+' › '+SUB}`):T('파일을 저장할 폴더를 아직 고르지 않았습니다.','No folder has been chosen for saving files.');c.textContent=root?T('저장 위치 바꾸기','Change the folder'):T('저장 위치 고르기','Choose a folder')};
    $('move').addEventListener('click',()=>ready.then(now));c.addEventListener('click',async()=>{await ask('');now()});
  }
}
