// 자막 읽기: SMI(SAMI), SRT, VTT, ASS/SSA → [{label, lang, cues:[{s,e,t}]}]
const Sub=(()=>{
  // 글자 방식이 적혀 있지 않은 옛 파일: 각 방식으로 읽어 그 언어에서 자주 쓰는 글자가 가장 많이 나오는 것을 고른다
  const OFTEN={'euc-kr':'이다는을가에의고하지은들를도로한어기나사아그서자있리해대시라인정게니것야내거만않너요네안보오마면수말일',gb18030:'的是我了不在有你这个人们他来到说就要会么对没那好去过吧吗什还得为都能知道想里后点她看天',big5:'的是我了不在有你這個人們他來到說就要會麼對沒那好去過吧嗎什還得為都能知道想裡後點她看天',shift_jis:'のはいにたをがてなでとしれかもるらだっんうよすこまさりくあけお','euc-jp':'のはいにたをがてなでとしれかもるらだっんうよすこまさりくあけお'};
  function legacy(b){
    const p=b.subarray(0,300000);let best='euc-kr',top=0;
    for(const[k,set]of Object.entries(OFTEN)){const t=new TextDecoder(k).decode(p),S=new Set(set);let n=0,hit=0,bad=0;for(const c of t){const x=c.codePointAt(0);if(x<0x80)continue;n++;if(x===0xFFFD||x>=0xE000&&x<0xF900||x>=0xFF61&&x<0xFFA0)bad++;else if(S.has(c))hit++}const q=n?(hit-bad*2)/n:0;if(q>top+.02){top=q;best=k}}
    return new TextDecoder(best).decode(b);
  }
  const decode=b=>{
    if(b[0]===0xFF&&b[1]===0xFE)return new TextDecoder('utf-16le').decode(b);
    if(b[0]===0xFE&&b[1]===0xFF)return new TextDecoder('utf-16be').decode(b);
    const h=b.subarray(0,400);let e=0,o=0;h.forEach((c,i)=>{if(!c)i%2?o++:e++});
    if(o>h.length/8)return new TextDecoder('utf-16le').decode(b);if(e>h.length/8)return new TextDecoder('utf-16be').decode(b);
    try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{ // 깨진 글자가 몇 개 섞였을 뿐인 UTF-8은 그대로 UTF-8로 읽는다
      const t=new TextDecoder().decode(b),x=(t.match(/\uFFFD/g)||[]).length,n=(t.match(/[^\x00-\x7F]/g)||[]).length;return x<=Math.max(2,n*.03)&&n>x*3?t:legacy(b)}
  };
  const ent=s=>{if(!s.includes('&'))return s;const t=document.createElement('textarea');t.innerHTML=s.replace(/</g,'&lt;');return t.value};
  const plain=s=>ent(s.replace(/<!--[\s\S]*?(-->|$)/g,'').replace(/<\/?[a-z][^<>]*>/gi,'')).replace(/[\u00a0\t ]+/g,' ').split('\n').map(l=>l.trim()).filter(Boolean).join('\n');
  const KO=/^(ko|kr)/i,NAME={ko:'한국어',en:'영어',ja:'일본어',zh:'중국어',sc:'중국어 간체',tc:'중국어 번체'};
  function smi(t){
    const css=/<style[\s\S]*?<\/style>/i.exec(t)?.[0]||'',cls={};
    for(const m of css.matchAll(/\.([\w-]+)\s*\{([^}]*)\}/g)){const lang=/lang\s*:\s*([\w-]+)/i.exec(m[2])?.[1]||'';cls[m[1].toUpperCase()]={name:/name\s*:\s*["']?([^;"'}]+)/i.exec(m[2])?.[1].trim()||'',lang}}
    const S=[...t.matchAll(/<sync\b[^>]*?start\s*=\s*["']?\s*(-?\d+)[^<>]*>?/gi)],by=new Map();
    S.forEach((m,i)=>{
      const body=t.slice(m.index+m[0].length,S[i+1]?.index??t.length).replace(/<\/body>[\s\S]*$/i,'').replace(/[\r\n]+/g,' ').replace(/<br\s*\/?>/gi,'\n'),ps=[...body.matchAll(/<p\b([^>]*)>/gi)],parts=ps.length?ps.map((p,k)=>[/class\s*=\s*["']?([\w-]+)/i.exec(p[1])?.[1].toUpperCase()||'',body.slice(p.index+p[0].length,ps[k+1]?.index)]):[['',body]];
      const seen=new Map();for(const[c,x]of parts){const v=plain(x);seen.set(c,seen.get(c)?seen.get(c)+(v&&'\n'+v):v)}
      for(const[c,v]of seen){if(!by.has(c))by.set(c,[]);by.get(c).push({s:+m[1]/1000,t:v})}
    });
    // 분류를 빠뜨렸거나 잘못 적은 몇 줄은 따로 떼지 않고 본 자막에 합친다
    const cnt=l=>l.filter(x=>x.t).length,big=[...by].sort((a,b)=>cnt(b[1])-cnt(a[1]))[0];
    if(big&&by.size>1)for(const[c,l]of[...by])if(c!==big[0]&&(c===''||!cls[c]&&cnt(l)<cnt(big[1])*.2||cnt(l)<cnt(big[1])*.02)&&(cnt(l)<cnt(big[1])*.5)){big[1].push(...l);by.delete(c)}
    return[...by].map(([c,l])=>{l.sort((a,b)=>a.s-b.s);return{label:NAME[(cls[c]?.lang||c).slice(0,2).toLowerCase().replace('kr','ko').replace('jp','ja').replace('cn','zh')]||cls[c]?.name||c,lang:cls[c]?.lang||(KO.test(c)?'ko':''),cues:l.map((x,i)=>({s:x.s,e:l[i+1]?.s??x.s+5,t:x.t})).filter(x=>x.t&&x.e>x.s)}});
  }
  const sec=(h,m,s,f)=>+(h||0)*3600+ +m*60+ +s+ +('0.'+f);
  function timed(t,vtt){
    const L=t.split(/\r\n|\r|\n/),R=/^\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})\s*--+>\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/,at=[];L.forEach((l,i)=>{const m=R.exec(l);if(m)at.push([i,m])});
    return[{label:'',lang:'',cues:at.map(([i,m],k)=>{
      let x=L.slice(i+1,at[k+1]?.[0]);
      if(vtt){const z=x.findIndex(l=>!l.trim());if(z>=0)x=x.slice(0,z)}
      else if(k<at.length-1){while(x.length&&!x.at(-1).trim())x.pop();if(/^\s*\d+\s*$/.test(x.at(-1)||'')&&(x.length===1||!x.at(-2).trim()||+x.at(-1)===+(L[i-1]||NaN)+1))x.pop()}
      return{s:sec(...m.slice(1,5)),e:sec(...m.slice(5,9)),t:plain(x.join('\n').replace(/<br\s*\/?>/gi,'\n').replace(/\{\\[^}]*\}/g,''))};
    }).filter(c=>c.t&&c.e>c.s)}];
  }
  const assText=x=>x.replace(/\{[^}]*\}/g,'').replace(/\\N|\\n/g,'\n').replace(/\\h/g,' ').split('\n').map(s=>s.trim()).filter(Boolean).join('\n');
  function ass(t){
    let F=null,on=false;const cues=[];
    for(const l of t.split(/\r\n|\r|\n/)){
      if(/^\s*\[/.test(l)){on=/^\s*\[events\]/i.test(l);continue}if(!on)continue;
      let m=/^\s*format\s*:(.*)/i.exec(l);if(m){F=m[1].split(',').map(x=>x.trim().toLowerCase());continue}
      m=/^\s*dialogue\s*:(.*)/i.exec(l);if(!m)continue;
      const f=F||['layer','start','end','style','name','marginl','marginr','marginv','effect','text'],p=m[1].split(','),g=k=>f.indexOf(k)<0?'':(p[f.indexOf(k)]||'').trim(),x=p.slice(f.length-1).join(','),T=s=>{const q=/(\d+):(\d+):(\d+)[.:](\d+)/.exec(s);return q?sec(...q.slice(1)):NaN};
      if(/\{[^}]*\\p[1-9]/.test(x))continue; // 글자가 아닌 그림
      const v=assText(x),s=T(g('start')),e=T(g('end'));if(v&&e>s)cues.push({s,e,t:v});
    }
    return[{label:'',lang:'',cues}];
  }
  function parse(bytes,name=''){
    const t=decode(bytes).replace(/^\ufeff/,''),r=/<sync\b/i.test(t)?smi(t):/^\s*\[(script info|events|v4\+? styles)\]/im.test(t)?ass(t):/--+>/.test(t)?timed(t,/^WEBVTT/.test(t)):[],l=r.filter(x=>x.cues.length);
    const tag=/[._-](ko|kor|kr|en|eng|ja|jpn|jp|zh[-_](?:hans|cn|sg)|zh[-_](?:hant|tw|hk)|zho?|chi|chs|cht|gb|big5|sc|tc)(?:[._-]\w+)?\.\w+$/i.exec(name)?.[1].toLowerCase(),code=tag&&(/^k/.test(tag)?'ko':/^e/.test(tag)?'en':/^j/.test(tag)?'ja':/hans|cn|sg|chs|gb|^sc/.test(tag)?'sc':/hant|tw|hk|cht|big5|^tc/.test(tag)?'tc':'zh');
    l.forEach(x=>{x.cues.sort((a,b)=>a.s-b.s);if(l.length===1&&code&&!x.lang){x.lang={sc:'zh-Hans',tc:'zh-Hant'}[code]||code;x.label=NAME[code]}});
    return l.sort((a,b)=>KO.test(b.lang)-KO.test(a.lang));
  }
  return{decode,parse,plain,assText,isName:n=>/\.(smi|sami|srt|vtt|ass|ssa)$/i.test(n)};
})();
