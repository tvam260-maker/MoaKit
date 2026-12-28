// LZH(LHA) 압축을 푼다. 압축 목록(zipbox.js)이 쓰는 모양 {files: {이름: {name, dir, date, async}}}으로 내준다. 화면에 내보이는 글은 없다
// 여는 방식: -lh0- -lz4-(압축하지 않음), -lh4- -lh5- -lh6- -lh7-. 더 옛 방식(-lh1- 등)은 목록에는 나오고 꺼낼 때 'old' 오류를 낸다
// 푼 뒤에 길이와 검사값(CRC-16)을 견준다. 다르면 'damaged' 오류를 낸다
const Lzh=(()=>{
  const CRC=(()=>{const t=new Uint16Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?c>>>1^0xA001:c>>>1;t[i]=c}return t})(),MAX=300<<20;
  const is=b=>b.length>21&&b[2]===45&&b[3]===108&&(b[4]===104||b[4]===122)&&b[6]===45&&b[20]<4; // "-lh?-", "-lz?-"
  const DICT={4:12,5:13,6:15,7:16};
  // 허프만 표: 길이 목록으로 부호를 찾는 표를 만든다. 가장 긴 부호의 비트 수만큼 한 번에 찾는다
  function table(L,n){
    let max=0;const cnt=new Uint16Array(18);for(let i=0;i<n;i++)if(L[i]){cnt[L[i]]++;if(L[i]>max)max=L[i]}
    if(!max||max>16)throw Error('damaged');let sum=0;for(let l=1;l<=max;l++)sum+=cnt[l]<<max-l;if(sum!==1<<max)throw Error('damaged');
    const t=new Uint16Array(1<<max);let p=0;for(let l=1;l<=max;l++)if(cnt[l])for(let i=0;i<n;i++)if(L[i]===l){t.fill(i,p,p+=1<<max-l)}return{t,max,L};
  }
  async function unpack(src,size,kind){
    const out=new Uint8Array(size),bits=DICT[kind],NP=bits+1,PB=kind>5?5:4;let pos=0,buf=0,left=0,end=src.length+8; // buf에는 늘 25비트 아래만 남는다
    const need=n=>{while(left<n){if(pos>end)throw Error('damaged');buf=(buf<<8|(pos<src.length?src[pos]:0))>>>0;pos++;left+=8}};
    const get=n=>{if(!n)return 0;need(n);left-=n;const v=buf>>>left&(1<<n)-1;buf&=(1<<left)-1;return v};
    const sym=T=>{if(!T.max)return T.one;need(T.max);const v=T.t[buf>>>left-T.max&(1<<T.max)-1];left-=T.L[v];buf&=(1<<left)-1;return v};
    function lens(nn,nb,skip){ // 길이표의 길이표, 거리표
      const n=get(nb);if(!n)return{max:0,one:get(nb)};if(n>nn)throw Error('damaged');const L=new Uint8Array(nn);
      for(let i=0;i<n;){let c=get(3);if(c===7)while(get(1))if(++c>16)throw Error('damaged');L[i++]=c;if(i===skip){let k=get(2);while(k--&&i<nn)L[i++]=0}}return table(L,nn);
    }
    function codes(T){ // 글자·길이표
      const n=get(9);if(!n)return{max:0,one:get(9)};if(n>510)throw Error('damaged');const L=new Uint8Array(510);
      for(let i=0;i<n;){const c=sym(T);if(c>2)L[i++]=c-2;else i+=c===0?1:c===1?get(4)+3:get(9)+20}return table(L,510);
    }
    let o=0,left0=0,C,P,rest=4<<20;
    while(o<size){
      if(!left0){left0=get(16)||65536;C=codes(lens(19,5,3));P=lens(NP,PB,-1);if(o>rest){rest=o+(4<<20);await new Promise(r=>setTimeout(r))}}
      left0--;const c=sym(C);if(c<256){out[o++]=c;continue}
      const p=sym(P),d=(p>1?(1<<p-1)+get(p-1):p)+1;let n=c-253;if(n>size-o)n=size-o;
      for(let f=o-d;n--;f++)out[o++]=f<0?32:out[f]; // 처음의 사전은 빈칸으로 차 있다
    }
    return out;
  }
  const crc=b=>{let c=0;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^c>>>8;return c};
  function parse(buf){
    const b=new Uint8Array(buf),v=new DataView(buf),E=[];let p=0;
    while(p+21<b.length&&b[p]){
      if(!is(b.subarray(p))){if(!E.length)throw Error('damaged');break}
      const lv=b[p+20],kind=String.fromCharCode(...b.subarray(p+2,p+7)),h={kind,lv,z:v.getUint32(p+7,true),size:v.getUint32(p+11,true),n:new Uint8Array(),dir:null,cp:0};const t=v.getUint32(p+15,true);let x=0,data;
      const dos=()=>new Date((t>>>25)+1980,(t>>>21&15)-1,t>>>16&31,t>>>11&31,t>>>5&63,(t&31)*2);
      if(lv<2){const H=b[p]+2,k=b[p+21];if(p+H>b.length||k>H-24)throw Error('damaged');let s=0;for(let i=p+2;i<p+H;i++)s+=b[i];if((s&255)!==b[p+1])throw Error('damaged');h.n=b.subarray(p+22,p+22+k);h.crc=v.getUint16(p+22+k,true);h.date=dos();data=p+H;if(lv){x=v.getUint16(p+H-2,true)}}
      else{const H=lv===2?v.getUint16(p,true):v.getUint32(p+24,true);h.crc=v.getUint16(p+21,true);h.date=new Date(t*1000);data=p+(lv===2?26:32);x=lv===2?v.getUint16(p+24,true):v.getUint32(p+28,true);h.end=p+H+(lv===2&&b[p+23]===75?2:0)} // OS-9(68K)의 LHA는 머리말 길이를 2 작게 적는다
      const w=lv===3?4:2;let used=0;
      while(x){if(x<w+1||data+x>b.length)throw Error('damaged');const k=b[data],d=b.subarray(data+1,data+x-w),D=new DataView(buf,data+1,x-w-1);
        if(k===1)h.n=d;else if(k===2)h.dir=d;else if(k===0x44)h.un=new TextDecoder('utf-16le').decode(d);else if(k===0x45)h.ud=new TextDecoder('utf-16le').decode(d).replace(/\uffff/g,'/');else if(k===0x46&&d.length>3)h.cp=D.getUint32(0,true);else if(k===0x42&&d.length>15){h.z=Number(D.getBigUint64(0,true));h.size=Number(D.getBigUint64(8,true))}
        used+=x;const y=w===4?v.getUint32(data+x-4,true):v.getUint16(data+x-2,true);data+=x;x=y}
      if(lv===1)h.z-=used;else if(lv>1)data=h.end;
      if(h.z<0||data<=p)throw Error('damaged');h.cut=data+h.z>b.length;h.d=b.subarray(data,data+h.z);p=data+h.z;E.push(h);
    }
    if(!E.length)throw Error('damaged');
    // 이름의 글자 방식은 적혀 있지 않은 일이 많다. 모든 이름이 맞는 방식을 UTF-8, 한글 완성형, 일본어, 중국어 차례로 찾는다
    const raw=E.flatMap(h=>[h.n,h.dir?h.dir.map(c=>c===255?47:c):null]).filter(Boolean),ok=c=>{try{const d=new TextDecoder(c,{fatal:true});raw.forEach(r=>d.decode(r));return true}catch{return false}},all=['utf-8','euc-kr','shift_jis','gb18030'].find(ok)||'euc-kr',CP={932:'shift_jis',949:'euc-kr',936:'gb18030',65001:'utf-8'};
    const files={};
    for(const h of E){
      const T=new TextDecoder(CP[h.cp]||all),dir=h.ud??(h.dir?T.decode(h.dir.map(c=>c===255?47:c)):'');let n=(dir&&!/[\/\\]$/.test(dir)?dir+'/':dir)+(h.un??T.decode(h.n).split('\0')[0]);n=n.replace(/\\/g,'/').replace(/^(?:[a-z]:)?\/+/i,'');
      const isDir=h.kind==='-lhd-';if(!n||isDir&&!n.replace(/\//g,''))continue;let k=n;for(let i=2;files[k];i++)k=n.replace(/(\.[^.\/]*)?$/,` (${i})$1`);
      files[k]={name:k,dir:isDir,date:isNaN(h.date)?new Date(0):h.date,kind:h.kind,_data:{uncompressedSize:h.size},async async(type){
        const m=/^-l(?:h([04567])|z(4))-$/.exec(h.kind);if(!m)throw Error('old');if(h.size>MAX)throw Error('big');if(h.cut)throw Error('damaged');
        const r=m[1]==='0'||m[2]?h.d.slice():await unpack(h.d,h.size,+m[1]);if(r.length!==h.size||crc(r)!==h.crc)throw Error('damaged');return type==='blob'?new Blob([r]):r}};
    }
    return{files};
  }
  return{is,parse};
})();
