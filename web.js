// Markdown과 HTML 파일을 전자책과 같은 틀(목차·검색·주목)로 열기 위해 책 한 권짜리 꾸러미로 바꾼다.
// 스크립트는 실행하지 않고, 인터넷에 있는 그림이나 꾸밈 파일도 불러오지 않는다.
const Web=(()=>{
  const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),slug=s=>s.toLowerCase().replace(/<[^>]*>/g,'').replace(/[^\p{L}\p{N}_\- ]/gu,'').trim().replace(/ /g,'-');
  function md(src){
    let L=src.replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n');const refs={},notes={},order=[];
    if(L[0]?.trim()==='---'){const z=L.findIndex((l,i)=>i>0&&/^(---|\.\.\.)\s*$/.test(l));if(z>0&&L.slice(1,z).every(l=>!l.trim()||/^\s*([\w-]+\s*:|-|#)|^\s+/.test(l)))L=L.slice(z+1)}
    {let f='';const keep=[];for(let i=0;i<L.length;i++){const l=L[i],q=/^ {0,3}(`{3,}|~{3,})/.exec(l);if(q){if(!f)f=q[1];else if(l.trim().startsWith(f)&&!l.trim().slice(f.length).replace(/[`~]/g,'').trim())f=''}
      let m;if(!f&&(m=/^ {0,3}\[\^([^\]]+)\]:\s*(.*)$/.exec(l))){const b=[m[2]];while(i+1<L.length&&/^ {2,}\S/.test(L[i+1]))b.push(L[++i].trim());notes[m[1]]=b.join('\n')}
      else if(!f&&(m=/^ {0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?(?:\s+["'(](.*)["')])?\s*$/.exec(l)))refs[m[1].toLowerCase()]=[m[2],m[3]||''];else keep.push(l)}L=keep}
    function inline(s){
      const K=[],put=h=>`\uE000${K.push(h)-1}\uE001`;
      s=s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g,(_,a,c)=>put('<code>'+esc(c.replace(/\n/g,' ').replace(/^ (.*[^ ].*) $/,'$1'))+'</code>')).replace(/\\([!-\/:-@\[-`{-~])/g,(_,c)=>put(esc(c))).replace(/<((?:https?|mailto):[^\s>]+)>/gi,(_,u)=>put(`<a href="${esc(u)}">${esc(u)}</a>`)).replace(/<\/?[a-zA-Z][^<>]*>|<!--[\s\S]*?-->/g,t=>put(t));
      const url=u=>u.replace(/\uE000(\d+)\uE001/g,(_,i)=>K[i].replace(/<[^>]*>/g,''));
      const DEST='\\(\\s*(?:<([^>]*)>|((?:[^\\s()]|\\([^\\s()]*\\))*))(?:\\s+["\'(]([\\s\\S]*?)["\')])?\\s*\\)';
      s=s.replace(new RegExp('!\\[([^\\]]*)\\]'+DEST,'g'),(_,a,x,y,t)=>put(`<img src="${esc(url(x??y))}" alt="${esc(url(a))}"${t?` title="${esc(t)}"`:''}/>`)).replace(/!\[([^\]]*)\]\[([^\]]*)\]/g,(m,a,r)=>{const k=refs[(r||a).toLowerCase()];return k?put(`<img src="${esc(k[0])}" alt="${esc(a)}"/>`):m});
      s=s.replace(/\[\^([^\]]+)\]/g,(m,k)=>{if(!(k in notes))return m;if(!order.includes(k))order.push(k);const n=order.indexOf(k)+1;return put(`<sup><a href="#fn-${n}" id="fnref-${n}">${n}</a></sup>`)});
      s=s.replace(new RegExp('\\[((?:[^\\[\\]]|\\[[^\\]]*\\])*)\\]'+DEST,'g'),(_,a,x,y)=>put(`<a href="${esc(url(x??y))}">`)+a+put('</a>')).replace(/\[([^\[\]]+)\](?:\[([^\]]*)\])?/g,(m,a,r)=>{const k=refs[(r||a).toLowerCase()];return k?put(`<a href="${esc(k[0])}">`)+a+put('</a>'):m});
      s=s.replace(/(^|[\s(])(https?:\/\/[^\s<>\uE000]*[^\s<>\uE000.,;:!?)'"\]])/g,(_,p,u)=>p+put(`<a href="${esc(u)}">${esc(u)}</a>`));
      s=esc(s).replace(/&amp;(#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi,'&$1;');
      s=s.replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g,'<strong><em>$1</em></strong>').replace(/\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)/g,'<strong>$1</strong>').replace(/(^|[^\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu,'$1<strong>$2</strong>').replace(/\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/g,'<em>$1</em>').replace(/(^|[^\p{L}\p{N}_])_(?=[^\s_])([^_]*?[^\s_])_(?![\p{L}\p{N}_])/gu,'$1<em>$2</em>').replace(/~~(?=\S)([\s\S]*?\S)~~/g,'<del>$1</del>');
      s=s.replace(/(?: {2,}|\\)\n/g,'<br/>');for(let k=0;k<5&&s.includes('\uE000');k++)s=s.replace(/\uE000(\d+)\uE001/g,(_,i)=>K[i]);return s;
    }
    const used={},head=(n,t)=>{const h=inline(t);let id=slug(h.replace(/&\w+;/g,''))||'h';const c=used[id]=(used[id]??-1)+1;if(c)id+='-'+c;return`<h${n} id="${esc(id)}">${h}</h${n}>`};
    const LI=/^( {0,3})([-*+]|\d{1,9}[.)])(?: +|$)/,HR=/^ {0,3}([-*_])(?: *\1){2,} *$/,ROW=l=>{let s=l.trim().replace(/^\|/,'').replace(/(^|[^\\])\|$/,'$1');const o=[];let b='',q='';for(let i=0;i<s.length;i++){if(s[i]==='\\'&&s[i+1]==='|'){b+='|';i++;continue}if(s[i]==='`')q=q?'':'`';if(s[i]==='|'&&!q){o.push(b.trim());b=''}else b+=s[i]}o.push(b.trim());return o},SEP=/^ {0,3}\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
    const starts=(l,n)=>/^ {0,3}(#{1,6}(\s|$)|>|`{3,}|~{3,})/.test(l)||HR.test(l)||LI.test(l)&&/^ {0,3}([-*+]|1[.)]) +\S/.test(l)||/^ {0,3}<\/?(div|table|p|pre|ul|ol|h[1-6]|details|summary|center|hr|blockquote|section|style|script)\b/i.test(l)||l.includes('|')&&n!==undefined&&n.includes('-')&&SEP.test(n)&&ROW(l).length===ROW(n).length;
    function blocks(L){
      let o='';for(let i=0;i<L.length;){
        const l=L[i];let m;if(!l.trim()){i++;continue}
        if(m=/^( {0,3})(`{3,}|~{3,})\s*([^`]*)$/.exec(l)){const b=[];i++;const end=new RegExp('^ {0,3}'+m[2][0]+'{'+m[2].length+',} *$');while(i<L.length&&!end.test(L[i]))b.push(L[i++].replace(new RegExp('^ {0,'+m[1].length+'}'),''));i++;o+=`<pre><code>${esc(b.join('\n'))}</code></pre>`;continue}
        if(m=/^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/.exec(l)){o+=head(m[1].length,m[2]||'');i++;continue}
        if(HR.test(l)){o+='<hr/>';i++;continue}
        if(/^ {0,3}>/.test(l)){const b=[];while(i<L.length&&(/^ {0,3}>/.test(L[i])||L[i].trim()&&!starts(L[i],L[i+1])&&b.at(-1)?.trim()))b.push(L[i++].replace(/^ {0,3}> ?/,''));const a=/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(b[0]||'');if(a)b[0]=`**${{NOTE:'참고',TIP:'도움말',IMPORTANT:'중요',WARNING:'주의',CAUTION:'경고'}[a[1].toUpperCase()]}**  `;o+=`<blockquote>${blocks(b)}</blockquote>`;continue}
        if((m=LI.exec(l))){
          const num=/\d/.test(m[2]),kind=x=>/\d/.test(x)?x.at(-1):x,k0=kind(m[2]),it=[];let loose=false;
          while(i<L.length&&(m=LI.exec(L[i]))&&kind(m[2])===k0&&!HR.test(L[i])){
            const w=m[1].length+m[2].length+(/\S/.test(L[i].slice(m[0].length))?Math.min(4,m[0].length-m[1].length-m[2].length):1),b=[L[i++].slice(w)];
            while(i<L.length){const x=L[i],ind=/^ */.exec(x)[0].length;if(!x.trim()){let j=i;while(j<L.length&&!L[j].trim())j++;if(j<L.length&&/^ */.exec(L[j])[0].length>=w){for(;i<j;i++)b.push('');loose=true;continue}break}
              if(ind>=w)b.push(x.slice(w));else if(LI.test(x)||starts(x,L[i+1])||!b.at(-1).trim())break;else b.push(x.trim());i++}
            it.push(b);let j=i;while(j<L.length&&!L[j].trim())j++;const y=j<L.length&&LI.exec(L[j]);if(j>i&&y&&kind(y[2])===k0){loose=true;i=j}else if(j>i)break}
          const st=num?parseInt(l.trim()):1;o+=num?`<ol${st!==1?` start="${st}"`:''}>`:'<ul>';
          for(const b of it){const t=/^\[([ xX])\]\s+/.exec(b[0]);if(t)b[0]=b[0].slice(t[0].length);let h=blocks(b);if(!loose)h=h.replace(/^<p>([\s\S]*?)<\/p>/,'$1');o+=`<li${t?' class="task"':''}>${t?(t[1]===' '?'☐ ':'☑ '):''}${h}</li>`}
          o+=num?'</ol>':'</ul>';continue}
        if(l.includes('|')&&i+1<L.length&&L[i+1].includes('-')&&SEP.test(L[i+1])&&ROW(l).length===ROW(L[i+1]).length){
          const al=ROW(L[i+1]).map(c=>/^:-+:$/.test(c)?'center':/-:$/.test(c)?'right':''),tr=(r,t)=>'<tr>'+al.map((a,k)=>`<${t}${a?` align="${a}"`:''}>${inline(r[k]||'')}</${t}>`).join('')+'</tr>';
          o+='<table><thead>'+tr(ROW(l),'th')+'</thead><tbody>';i+=2;while(i<L.length&&L[i].trim()&&(L[i].includes('|')||!starts(L[i])))o+=tr(ROW(L[i++]),'td');o+='</tbody></table>';continue}
        if(/^ {4}/.test(l)){const b=[];while(i<L.length&&(/^ {4}/.test(L[i])||!L[i].trim()))b.push(L[i++].slice(4));while(b.length&&!b.at(-1).trim())b.pop();o+=`<pre><code>${esc(b.join('\n'))}</code></pre>`;continue}
        if(m=/^ {0,3}<(?:!--|\/?([a-zA-Z][\w-]*)(?=[\s\/>]))/.exec(l)){
          const t=(m[1]||'!--').toLowerCase(),raw=/^(pre|script|style|textarea)$/.test(t),blk=raw||t==='!--'||/^(address|article|aside|blockquote|body|center|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|head|header|hr|html|iframe|li|link|main|menu|meta|nav|ol|p|section|summary|table|tbody|td|tfoot|th|thead|title|tr|ul|video|audio|picture)$/.test(t);
          if(blk){const b=[],end=raw?new RegExp('</'+t+'>','i'):t==='!--'?/-->/:null;if(end){do b.push(L[i]);while(!end.test(L[i++])&&i<L.length)}else while(i<L.length&&L[i].trim())b.push(L[i++]);o+=b.join('\n')+'\n';continue}}
        const b=[l];i++;let set=0;while(i<L.length&&L[i].trim()){if(/^ {0,3}(=+|-+) *$/.test(L[i])){set=L[i].trim()[0]==='='?1:2;i++;break}if(starts(L[i],L[i+1]))break;b.push(L[i++])}
        const t=b.map(x=>x.trimStart()).join('\n').trimEnd();o+=set?head(set,t):`<p>${inline(t)}</p>`;
      }return o}
    let h=blocks(L);if(order.length){let f='';for(let i=0;i<order.length;i++)f+=`<li id="fn-${i+1}">${inline(notes[order[i]])} <a href="#fnref-${i+1}">↩</a></li>`;h+=`<hr/><ol>${f}</ol>`}
    return h;
  }
  const CSS='body{font-family:system-ui,"Noto Sans KR",sans-serif;line-height:1.7;padding:20px;word-break:keep-all;overflow-wrap:anywhere}h1,h2,h3,h4,h5,h6{line-height:1.35;margin:1.4em 0 .5em}h1{font-size:1.7em;margin-top:.3em}h2{font-size:1.35em;border-bottom:1px solid #d5dee6;padding-bottom:.25em}h3{font-size:1.15em}p,ul,ol,table,pre,blockquote{margin:0 0 1em}ul,ol{padding-left:1.6em}li{margin:.25em 0}li.task{list-style:none;margin-left:-1.2em}pre{background:#f2f5f8;border:1px solid #dbe3ea;border-radius:6px;padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.9em;line-height:1.5}code{font-family:ui-monospace,Consolas,"D2Coding",monospace;background:#eef2f6;border-radius:4px;padding:.1em .3em;font-size:.92em}pre code{background:none;padding:0;font-size:1em}table{border-collapse:collapse;width:100%}th,td{border:1px solid #c5d0d9;padding:7px 10px;text-align:left;vertical-align:top}th{background:#f2f5f8}th[align=center],td[align=center]{text-align:center}th[align=right],td[align=right]{text-align:right}blockquote{border-left:4px solid #8fb4d0;padding:.2em 0 .2em 1em;color:#3f5364}blockquote p:last-child{margin-bottom:0}hr{border:0;border-top:1px solid #c5d0d9;margin:1.6em 0}img{max-width:100%}';
  function text(b,html){
    if(b[0]===0xEF&&b[1]===0xBB)return new TextDecoder().decode(b);
    if(html){const m=/<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(new TextDecoder('latin1').decode(b.subarray(0,4096)))?.[1];if(m&&!/^utf-?(8|16)/i.test(m))try{return new TextDecoder(m).decode(b)}catch{}}
    return Sub.decode(b).replace(/^\ufeff/,'');
  }
  // 브라우저가 통째로 저장한 웹 페이지(MHT). 메일처럼 여러 조각을 이어 놓은 파일에서 본문을 찾고 그림과 꾸밈을 제자리에 넣는다
  const isMht=(b,h=String.fromCharCode(...b.subarray(0,3000)))=>/^(?:[\w-]+:|\s)/.test(h)&&/^content-type:\s*multipart\/related/im.test(h);
  function mht(b,F){
    const bin=(a,z)=>{let t='';for(let i=a;i<z;i+=32768)t+=String.fromCharCode(...b.subarray(i,Math.min(z,i+32768)));return t},all=bin(0,b.length);
    const heads=t=>{const h={};for(const m of t.replace(/\r?\n[ \t]+/g,' ').matchAll(/^([\w-]+):[ \t]*(.*?)\s*$/gm))h[m[1].toLowerCase()]??=m[2];return h},gap=(from)=>{const m=/\r?\n\r?\n/g;m.lastIndex=from;const x=m.exec(all);return x?[x.index,m.lastIndex]:[all.length,all.length]};
    const raw=(t,how)=>{how=(how||'').toLowerCase();if(how==='base64'){try{t=atob(t.replace(/[^A-Za-z0-9+\/]/g,''))}catch{t=''}}else if(how==='quoted-printable')t=t.replace(/[ \t]*=\r?\n/g,'').replace(/=([0-9A-Fa-f]{2})/g,(_,x)=>String.fromCharCode(parseInt(x,16)));const o=new Uint8Array(t.length);for(let i=0;i<t.length;i++)o[i]=t.charCodeAt(i);return o};
    const parts=[];(function split(a,z,deep){
      const[e,s]=gap(a),h=heads(all.slice(a,e)),ty=h['content-type']||'text/plain',bd=/^multipart\//i.test(ty)&&/boundary\s*=\s*(?:"([^"]+)"|([^\s;]+))/i.exec(ty);
      if(!bd){parts.push({h,type:ty.split(';')[0].trim().toLowerCase(),set:/charset\s*=\s*"?([\w-]+)/i.exec(ty)?.[1],id:(h['content-id']||'').replace(/^<|>$/g,''),url:h['content-location']||'',a:s,z});return}
      const k='--'+(bd[1]??bd[2]);let p=all.indexOf(k,s);while(p>=0&&p<z&&deep<5){const n=all.indexOf('\n',p);if(n<0||all.startsWith('--',p+k.length))break;let q=all.indexOf('\n'+k,n);const x=q<0||q>z?z:q;split(n+1,all[x-1]==='\r'?x-1:x,deep+1);p=q<0?-1:q+1}
    })(0,all.length,0);
    const bytes=p=>p.b??=raw(all.slice(p.a,p.z),p.h['content-transfer-encoding']),str=p=>{const y=bytes(p);if(p.set)try{return new TextDecoder(p.set).decode(y)}catch{}return p.type==='text/html'?text(y,true):Sub.decode(y)};
    const by=new Map();for(const p of parts){if(p.url&&!by.has(p.url))by.set(p.url,p);if(p.id)by.set('cid:'+p.id,p)}
    const find=(u,base)=>{u=(u||'').trim();if(!u||/^data:/i.test(u))return null;let v=by.get(u);if(!v)try{const w=new URL(u,base||undefined).href;v=by.get(w)||by.get(w.split('#')[0])}catch{}if(!v&&/^cid:/i.test(u))try{v=by.get('cid:'+decodeURIComponent(u.slice(4)))}catch{}return v||null};
    // 화면 틀 안에 본문이 따로 있는 페이지가 있다(클로드의 아티팩트 등). 첫 문서보다 글이 두 배 넘게 든 틀이 있으면 그것을 연다
    const H=parts.filter(p=>/^(text\/html|application\/xhtml\+xml)$/.test(p.type)).map(p=>{const x=new DOMParser().parseFromString(str(p),'text/html');
      for(let k=0;k<20;k++){const T=[...x.querySelectorAll('template[shadowmode],template[shadowrootmode]')];if(!T.length)break;for(const t of T)t.replaceWith(t.content)}
      const y=x.body.cloneNode(true);y.querySelectorAll('script,style,noscript,template').forEach(e=>e.remove());return{p,x,n:y.textContent.replace(/\s+/g,'').length}});
    if(!H.length)throw new Epub.EpubError('저장된 웹 페이지(MHT)에서 본문을 찾지 못했습니다.');const top=H.reduce((a,c)=>c.n>a.n?c:a,H[0]),{p,x}=top.n>H[0].n*2?top:H[0],base=x.querySelector('base[href]')?.href||p.url;
    let k=0;const put=q=>{if(!q.f){q.f='mht'+ ++k+(/font|woff|opentype|truetype/.test(q.type)?'.'+(/woff2/.test(q.type+q.url)?'woff2':/woff/.test(q.type+q.url)?'woff':/otf|opentype/.test(q.type+q.url)?'otf':'ttf'):'');F.set(q.f,bytes(q))}return q.f};
    const css=(t,from,deep=0)=>t.replace(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?[^;]*;/gi,(_,u)=>{const q=deep<4&&find(u,from);return q?css(str(q),q.url||from,deep+1):''}).replace(/url\(\s*(["']?)(.*?)\1\s*\)/gi,(m,_,u)=>{if(/^(data:|#)/i.test(u))return m;const q=find(u,from);return q?`url("${put(q)}")`:'url("data:,")'});
    for(const e of x.querySelectorAll('link')){const q=/stylesheet/i.test(e.rel)&&!/alternate/i.test(e.rel)&&find(e.getAttribute('href'),base);if(q){const s=x.createElement('style');s.textContent=css(str(q),q.url||base);if(e.media&&!/^(all|screen)$/i.test(e.media))s.textContent=`@media ${e.media}{${s.textContent}}`;e.replaceWith(s)}else e.remove()}
    for(const e of x.querySelectorAll('style'))if(!/url\("mht/.test(e.textContent))e.textContent=css(e.textContent,base);
    for(const e of x.querySelectorAll('img,image')){const a=e.localName==='img'?'src':e.hasAttribute('href')?'href':'xlink:href',q=find(e.getAttribute(a),base);if(q)e.setAttribute(a,put(q))}
    for(const e of x.querySelectorAll('a[href]')){const u=e.getAttribute('href');let v='';try{v=new URL(u,base).href}catch{}if(v&&base&&v.split('#')[0]===base.split('#')[0]&&v.includes('#'))e.setAttribute('href',v.slice(v.indexOf('#')));else if(/^https?:/i.test(v))e.setAttribute('href',v)}
    x.querySelectorAll('base').forEach(e=>e.remove());return x;
  }
  // 전자책 해석기에 넘길 가상의 꾸러미
  // 텍스트 파일: 한 줄이 한 문단이고, 빈 줄은 사이를 띄운다
  const plain=t=>`<!DOCTYPE html><html><head><title></title><style>body{font-family:system-ui,"Noto Sans KR",sans-serif;line-height:1.8;padding:20px;word-break:${/[가-힣]/.test(t.slice(0,5000))?'keep-all':'normal'};overflow-wrap:anywhere}p{margin:0 0 .35em;white-space:pre-wrap}p.gap{margin-bottom:1.2em}</style></head><body>${t.replace(/[\0-\x08\x0b\x0e-\x1f\ufffe\uffff]/g,'').split(/\r\n?|[\n\f]/).map((l,i,a)=>l.trim()?`<p${a[i+1]!=null&&!a[i+1].trim()?' class="gap"':''}>${esc(l.trimEnd())}</p>`:'').join('\n')}</body></html>`;
  async function pack(bytes,name,type,friends=[]){
    const F=new Map(),t=type==='MHT'?'':text(bytes,type==='HTML'),x=type==='MHT'?mht(bytes,F):new DOMParser().parseFromString(type==='TXT'?plain(t):type==='MD'?`<!DOCTYPE html><html><head><title></title><style>${CSS}</style></head><body>${md(t)}</body></html>`:t,'text/html'),E=new TextEncoder();
    x.querySelectorAll('script,template,base').forEach(e=>e.remove());let k=0,toc='';
    for(const i of x.querySelectorAll('img')){const s=i.getAttribute('src')||'',m=/^data:image\/[\w.+-]+((?:;[^,;]+)*),([\s\S]*)$/i.exec(s)||/^data:image\/[\w.+-]+((?:;[^,;]+)*),([\s\S]*)$/i.exec(i.dataset.src||'');if(m)try{const d=/base64/i.test(m[1])?Uint8Array.from(atob(m[2].replace(/\s/g,'')),c=>c.charCodeAt(0)):E.encode(decodeURIComponent(m[2]));F.set('data'+ ++k,d);i.setAttribute('src','data'+k)}catch{}}
    let h=[...x.body.querySelectorAll('h1,h2,h3,h4')].filter(e=>e.textContent.trim());const lv=Math.min(...h.map(e=>+e.localName[1]),4);h=h.filter(e=>+e.localName[1]<=lv+2);
    h.forEach((e,i)=>{if(!e.id)e.id='toc-'+i;toc+=`<navPoint><navLabel><text>${esc(e.textContent.trim())}</text></navLabel><content src="doc.html#${esc(encodeURIComponent(e.id))}"/></navPoint>`});
    if(!x.body.textContent.trim()&&!x.body.querySelector('img,svg'))throw new Epub.EpubError(type==='HTML'||type==='MHT'?'표시할 내용이 없습니다. 스크립트로 내용을 만드는 웹 페이지는 열 수 없습니다.':'빈 문서입니다.');
    // 부록 목차에는 단계가 없으므로 앞에 빈칸 대신 lv를 나중에 채운다
    const title=x.title.trim()||(type==='MD'?x.querySelector('h1')?.textContent.trim():'')||'',S={
      'META-INF/container.xml':'<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>',
      'book.opf':`<package><metadata><title>${esc(title)}</title></metadata><manifest><item id="d" href="doc.html" media-type="application/xhtml+xml"/><item id="n" href="toc.ncx" media-type="application/x-dtbncx+xml"/></manifest><spine toc="n"><itemref idref="d"/></spine></package>`,
      'toc.ncx':`<ncx><navMap>${toc}</navMap></ncx>`,'doc.html':new XMLSerializer().serializeToString(x)};
    for(const n in S)F.set(n,E.encode(S[n]));for(const f of friends)F.set(f.name,new Uint8Array(await f.arrayBuffer()));
    const low=new Map([...F.keys()].map(n=>[n.toLowerCase(),n])),get=n=>{const b=F.get(n)??F.get(low.get(n.toLowerCase()))??F.get(low.get(n.toLowerCase().split('/').pop()));return b?{async:async k=>k==='uint8array'?b:btoa(Array.from(b,c=>String.fromCharCode(c)).join(''))}:null};
    return{files:Object.fromEntries([...F.keys()].map(n=>[n,1])),file:get,levels:h.map(e=>+e.localName[1]-lv)};
  }
  // 휴대폰의 파일 앱이 이름에서 .md 같은 꼬리를 떼거나 뒤에 글자를 붙여 건네는 일이 있다. 이름으로 모르면 내용을 보고 글인지 가린다
  function guess(name,b){
    const m=/\.(md|markdown|mkd|mdown|txt|x?html?)(?![a-z0-9])/i.exec(name)?.[1].toLowerCase(),h=b.subarray(0,65536);if(!b.length||h.includes(0))return'';
    if(!m&&/\.(pdf|hwpx?|do[ct][xm]?|xl[st][xm]?|pp[st][xm]?|pot[xm]?|epub|zip|cbz|cbr|rar|7z|jpe?g|png|gif|webp|bmp|svg|heic|heif|tiff?|avif|mp[34]|m4[av]|mov|mkv|webm|avi|wav|ogg|opus|flac|aac|amr|wma|wmv|3gp)\s*$/i.test(name))return''; // 깨진 문서를 글로 열지 않는다
    let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(h,{stream:true})}catch{if(!m)return'';t=''}
    if((t.match(/[\x01-\x08\x0e-\x1a\x1c-\x1f]/g)||[]).length>t.length/200)return'';
    if(m)return/^m/.test(m)?'MD':m==='txt'?'TXT':'HTML';
    return/^ {0,3}#{1,6} \S/m.test(t)||/!?\[[^\]\n]*\]\([^)\n]+\)/.test(t)||/\*\*\S[^*\n]*\*\*/.test(t)?'MD':t.trim()?'TXT':'';
  }
  const typeOf=(name,b)=>/\.mht(ml)?$/i.test(name)||b&&isMht(b)?'MHT':/\.txt$/i.test(name)?'TXT':/\.(md|markdown|mkd|mdown)$/i.test(name)?'MD':/\.x?html?$/i.test(name)||b&&/^\s*(<!--[\s\S]*?-->\s*)?(<!doctype html|<html[\s>])/i.test(new TextDecoder('latin1').decode(b.subarray(0,1024)))?'HTML':b?guess(name,b):'';
  return{md,pack,typeOf};
})();
