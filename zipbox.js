// 압축파일(ZIP, LZH)에 든 문서의 목록을 보여 주고, 고른 문서를 연다. app.js의 open()이 부른다. 두 언어를 함께 담는다
// 압축은 기기 안에서 풀고, 고른 문서만 푼다. 압축파일은 바꾸지 않는다
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e};
const inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})();
if(!inWide&&window.openFiles&&$('read')){
  const css=el('style');css.textContent=`#zdlg{width:min(560px,calc(100% - 24px));padding:0;overflow:hidden}#zdlg[open]{display:flex;flex-direction:column;height:min(760px,calc(100% - 32px))}#zdlg header{padding:16px 16px 12px;border-bottom:1px solid var(--line)}#zdlg h2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}#zdlg textarea{width:100%;height:44px;margin-top:10px;padding:9px 12px;font:inherit;border:1px solid var(--line);border-radius:var(--r);background:var(--bg);color:var(--ink);resize:none;overflow:hidden;white-space:nowrap}
#zdlg #zmsg{margin-top:8px;font-weight:600;color:#ffd54a}#zlst{flex:1;overflow-y:auto;overscroll-behavior:contain}#zlst h3{position:sticky;top:0;margin:0;padding:8px 16px;font-size:14px;font-weight:600;color:var(--sub);background:var(--up);overflow-wrap:anywhere}#zlst ul{list-style:none;margin:0;padding:0}#zlst li+li{border-top:1px solid var(--line)}#zlst li button{display:block;width:100%;margin:0;min-height:52px;padding:8px 16px;border:0;border-radius:0;background:none;text-align:left;font-weight:500;line-height:1.4;white-space:normal;outline-offset:-3px}#zlst li span{display:block;overflow-wrap:anywhere}#zlst li small{font-size:13px;font-weight:400;color:var(--sub)}#zlst li .on{background:var(--up)}#zlst li .on span{color:var(--sky);font-weight:600}#zdlg footer{display:flex;gap:8px;padding:12px 16px;border-top:1px solid var(--line)}#zdlg footer button{margin:0}#zback{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}`;document.head.append(css);
  const d=el('dialog');d.id='zdlg';d.setAttribute('aria-labelledby','zh');const hd=el('header'),h=el('h2'),sum=el('p'),q=el('textarea','one'),msg=el('p'),L=el('div'),ft=el('footer'),up=el('button','',T('바깥 목록','Outer list')),x=el('button','',T('닫기','Close'));
  h.id='zh';h.tabIndex=-1;h.style.outline='none';msg.id='zmsg';msg.setAttribute('role','status');L.id='zlst';q.id='zq';q.rows=1;q.wrap='off';q.autocomplete='off';q.setAttribute('autocapitalize','off');q.spellcheck=false;q.placeholder=T('파일 이름 찾기','Find a file name');q.setAttribute('aria-label',q.placeholder);
  hd.append(h,sum,q,msg);ft.append(up,x);d.append(hd,L,ft);document.body.append(d);
  const btn=el('button','',T('압축 목록','Archive list'));btn.id='zbtn';btn.hidden=true;$('read').before(btn);
  const home=el('button');home.id='zback';home.hidden=true;document.querySelector('#empty>label[for=file]').after(home);
  const DOC=/\.(pdf|hwpx?|docx|docm|dotx|xlsx|xlsm|pptx|ppsx|pptm|potx|epub|csv|tsv|md|markdown|mkd|mdown|x?html?|mht|mhtml|txt|zip|cbz|lzh|lha)$/i,PIC=/\.(jpe?g|jfif|png|gif|webp|bmp|avif|hei[cf]|tiff?)$/i,MAX=300<<20,O=new Intl.Collator(en?'en':'ko',{numeric:true}),tick=()=>dispatchEvent(new Event('click')); // 뒤로 가기가 창을 알아보게 한다
  const mb=n=>n>=1<<20?(n/(1<<20)).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
  // 이름의 글자 방식을 적지 않은 압축파일: UTF-8이 아니면 한글 윈도(CP949), 일본어, 중국어 차례로 맞춰 본다
  const name=b=>{if(typeof b==='string')return b;for(const c of['utf-8','euc-kr','shift_jis','gb18030'])try{return new TextDecoder(c,{fatal:true}).decode(b)}catch{}return new TextDecoder('euc-kr').decode(b)};
  let box=null,cur=null,busy=false; // box: 지금 목록, cur: 거기서 연 파일
  function make(zip,title,outer){
    const all=Object.values(zip.files).map(e=>({e,p:e.name.replace(/\\/g,'/').normalize('NFC')})).filter(o=>!o.e.dir&&!o.p.endsWith('/')&&!/(^|\/)(__MACOSX\/|\.|~\$|Thumbs\.db$|desktop\.ini$)/i.test(o.p));
    for(const o of all){o.n=o.p.split('/').pop();o.dir=o.p.slice(0,-o.n.length-1);o.size=o.e._data?.uncompressedSize||0}
    const list=all.filter(o=>DOC.test(o.n)).sort((a,b)=>O.compare(a.dir,b.dir)||O.compare(a.n,b.n));
    // 모두 한 폴더 아래에 있으면 그 폴더 이름은 되풀이하지 않는다
    let top=list.length?list[0].dir.split('/'):[];for(const o of list){const s=o.dir.split('/');let i=0;while(i<top.length&&s[i]===top[i])i++;top=top.slice(0,i)}
    const cut=top.join('/').length;for(const o of list)o.head=o.dir.slice(cut).replace(/^\//,'');
    const pics=all.filter(o=>PIC.test(o.n)).sort((a,b)=>O.compare(a.p,b.p));
    return{all,list,pics,title,outer,q:'',y:0,seen:new Set()};
  }
  function draw(){
    const b=box,w=b.q.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean),R=b.list.filter(o=>w.every(k=>o.p.toLowerCase().includes(k)));let head=null,ul;L.replaceChildren();
    // 그림이 여러 장이면 책처럼 이어 볼 수 있다. 문서를 찾는 동안에는 감춘다
    if(b.pics.length>1&&!w.length){const u=el('ul'),li=el('li'),g=el('button');g.type='button';g.id='zpics';g.append(el('span','',T(`그림 ${b.pics.length}장 이어 보기`,`View ${b.pics.length} pictures in a row`)),el('small','',mb(b.pics.reduce((a,o)=>a+o.size,0))));g.addEventListener('click',()=>view(b));li.append(g);u.append(li);L.append(u)}
    for(const o of R){
      if(!ul||o.head!==head){head=o.head;if(head)L.append(el('h3','',head));ul=el('ul');L.append(ul)}
      const li=el('li'),g=el('button'),on=cur&&cur.o===o&&window.moaMark?.file===cur.f;g.type='button';if(on){g.className='on';g.setAttribute('aria-current','true')}
      g.append(el('span','',o.n),el('small','',mb(o.size)+(on?T(' · 지금 보는 문서',' · open now'):b.seen.has(o)?T(' · 열어 봄',' · opened'):'')));g.addEventListener('click',()=>pick(o));li.append(g);ul.append(li)}
    const left=b.all.length-b.list.length-(b.pics.length>1?b.pics.length:0);h.textContent=b.title;
    sum.textContent=(w.length?T(`문서 ${b.list.length}개 가운데 ${R.length}개`,`${R.length} of ${b.list.length} documents`):T(`문서 ${b.list.length}개`,`${b.list.length} document${b.list.length===1?'':'s'}`))+(left?T(`. 문서로 열 수 없는 파일 ${left}개는 뺐습니다.`,`. ${left} file${left===1?' that is':'s that are'} not a readable document left out.`):'');
    q.hidden=b.list.length<8;up.hidden=!b.outer;
  }
  function open(t=''){q.value=box.q;msg.textContent=t;draw();if(!d.open)d.showModal();h.focus({preventScroll:true});L.scrollTop=box.y;tick()}
  // 그림만 꺼내 한 묶음으로 연다. 하나씩 꺼내어 한꺼번에 드는 메모리를 줄인다
  async function view(b){
    if(busy)return;busy=true;const tell=t=>{if(d.open)msg.textContent=t;else if(t){const m=$('msg');m.hidden=false;m.className='info';m.textContent=t}};
    try{
      if(b.pics.reduce((a,o)=>a+o.size,0)>600<<20)throw Error('big');
      const F=[];for(const[i,o]of b.pics.entries()){if(i%10===0)tell(T(`그림을 꺼내는 중… ${i}/${b.pics.length}`,`Extracting pictures… ${i}/${b.pics.length}`));const f=new File([await o.e.async('blob')],o.n,{lastModified:+o.e.date||0});Object.defineProperty(f,'webkitRelativePath',{value:o.p});F.push(f)}
      F[0].from=b.title;d.close();await window.openFiles(F);busy=false;if(window.moaMark?.file===F[0]&&b.list.length){cur={f:F[0],o:null,b};mark()}
    }catch(e){busy=false;console.error(e);const t=e.message==='big'?T('그림이 너무 많아 한꺼번에 열 수 없습니다(600MB까지). 나누어 압축한 뒤 여세요.','Too many pictures to open at once (600 MB at most). Split the archive first.'):/encrypt/i.test(e.message)?T('암호가 걸린 압축파일입니다. 파일 앱에서 압축을 푼 뒤 여세요.','This ZIP is password-protected. Extract it with a file app first.'):e.message==='old'?old:T('그림을 꺼내지 못했습니다. 압축파일이 손상되었을 수 있습니다.','The pictures could not be extracted. The archive may be damaged.');tell(t);$('msg').className=''}
  }
  async function pick(o){
    if(busy)return;busy=true;const b=box;b.y=L.scrollTop;msg.textContent=T('여는 중…','Opening…');
    try{
      if(o.size>MAX)throw Error('big');
      const F=async o=>new File([await o.e.async('uint8array')],o.n,{lastModified:+o.e.date||0});
      const f=await F(o);
      if(/\.(zip|cbz|lzh|lha)$/i.test(o.n)){const z=await inner(f,o.n),n=make(z,o.n,b);if(!Object.keys(z.files).some(k=>/^Contents\/section\d+\.xml$/i.test(k))){if(!n.list.length&&n.pics.length){b.seen.add(o);busy=false;return view(n)}if(!n.list.length)throw Error('none');box=n;b.seen.add(o);busy=false;return open()}}
      // 웹 문서와 마크다운은 거기서 부르는 그림과 꾸밈 파일도 함께 넘긴다
      const more=[];if(/\.(md|markdown|mkd|mdown|x?html?)$/i.test(o.n)){let t=await f.text(),n=0;try{t+=decodeURI(t)}catch{t+=t.replace(/%20/g,' ')}
        const got=new Set();for(const k of b.all){if(!/\.(png|jpe?g|gif|webp|bmp|svg|css)$/i.test(k.n)||got.has(k.n)||o.dir&&!k.p.startsWith(o.dir+'/')&&!t.includes('../')||!t.includes(k.n)||(n+=k.size)>60<<20||more.length>=200)continue;got.add(k.n);more.push(await F(k))}}
      d.close();await window.openFiles([f,...more]);
      if(window.moaMark?.file===f){cur={f,o,b};b.seen.add(o);busy=false;return mark()}
      const t=$('msg');busy=false;if(!t.hidden&&t.textContent){const s=t.textContent;t.hidden=true;open(s)} // 열지 못했으면 까닭과 함께 목록으로 돌아온다
    }catch(e){busy=false;console.error(e);if(!d.open)open();msg.textContent=e.message==='big'?T('파일이 너무 커서 열 수 없습니다(300MB까지).','The file is too large to open (300 MB at most).'):e.message==='none'?T('안에 든 압축파일에 열 수 있는 문서가 없습니다.','The inner archive has no document that can be opened.'):/encrypt/i.test(e.message)?T('암호가 걸린 압축파일입니다. 파일 앱에서 압축을 푼 뒤 여세요.','This ZIP is password-protected. Extract it with a file app first.'):e.message==='old'?old:T('이 파일을 꺼내지 못했습니다. 압축파일이 손상되었을 수 있습니다.','This file could not be extracted. The archive may be damaged.')}
  }
  // 압축파일 안의 압축파일
  async function inner(f,n){const b=await f.arrayBuffer();if(/\.(lzh|lha)$/i.test(n)){await window.moaMark.load('lzh.js');return Lzh.parse(b)}await window.moaMark.load('lib/jszip.min.js');return JSZip.loadAsync(b,{decodeFileName:name})}
  const old=T('옛 방식으로 압축되어 꺼낼 수 없습니다. LZH는 lh4부터 lh7까지만 풉니다. PC에서 풀어 여세요.','This file uses an older compression method that is not supported. LZH files with methods lh4 to lh7 can be opened.');
  function mark(){btn.hidden=!(cur&&window.moaMark?.file===cur.f);home.hidden=!box;if(box)home.textContent=T('압축 목록: ','Archive list: ')+box.title}
  addEventListener('moadoc',()=>queueMicrotask(mark));
  btn.addEventListener('click',()=>{if(cur)box=cur.b;open()});home.addEventListener('click',()=>open());up.addEventListener('click',()=>{if(busy)return;box=box.outer;open()});x.addEventListener('click',()=>d.close());
  d.addEventListener('close',()=>{if(box)box.y=L.scrollTop||box.y;mark();tick()});
  q.addEventListener('input',()=>{if(/[\r\n]/.test(q.value)){q.value=q.value.replace(/[\r\n]+/g,'');q.blur()}box.q=q.value;msg.textContent='';draw();L.scrollTop=0});
  // app.js가 문서가 아닌 ZIP을 만나면 부른다. 열 문서가 없으면 false
  window.moaZip={name,show(zip,f){const n=make(zip,f.name,null);if(!n.list.length){if(!n.pics.length)return false;box=null;view(n);mark();return true}box=n;open();mark();return true}};
}
