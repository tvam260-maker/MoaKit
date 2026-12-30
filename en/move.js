const Move=(()=>{
  class MoveError extends Error{}
  const T=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?c>>>1^0xEDB88320:c>>>1;t[i]=c>>>0}return t})(),STEP=4<<20,MAX=0xF0000000;
  async function crc(b,on){let c=0xFFFFFFFF;for(let p=0;p<b.size;p+=STEP){const a=new Uint8Array(await b.slice(p,p+STEP).arrayBuffer());for(let i=0;i<a.length;i++)c=T[(c^a[i])&255]^c>>>8;on?.(a.length)}return(c^0xFFFFFFFF)>>>0}
  const safe=n=>(n||'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/^\.+/,'_').slice(-120)||'file';
  // list: [[이름, Blob]] → Blob
  async function pack(list,prog){
    const all=list.reduce((a,x)=>a+x[1].size,0);if(all>MAX||list.length>60000)throw new MoveError("There is too much data for one file. Leave out audio and video, then export.");
    let done=0,off=0;const out=[],dir=[],d=new Date(),dt=((d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate())&0xFFFF,tm=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1;
    for(const[n,b]of list){
      const name=new TextEncoder().encode(n),c=await crc(b,x=>prog?.((done+=x)/(all||1)));
      const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,c,true);h.setUint32(18,b.size,true);h.setUint32(22,b.size,true);h.setUint16(26,name.length,true);
      const e=new DataView(new ArrayBuffer(46));e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(8,0x800,true);e.setUint16(12,tm,true);e.setUint16(14,dt,true);e.setUint32(16,c,true);e.setUint32(20,b.size,true);e.setUint32(24,b.size,true);e.setUint16(28,name.length,true);e.setUint32(42,off,true);
      out.push(h.buffer,name,b);dir.push(e.buffer,name);off+=30+name.length+b.size;
    }
    const size=dir.reduce((a,x)=>a+x.byteLength,0),z=new DataView(new ArrayBuffer(22));z.setUint32(0,0x06054b50,true);z.setUint16(8,list.length,true);z.setUint16(10,list.length,true);z.setUint32(12,size,true);z.setUint32(16,off,true);
    return new Blob([...out,...dir,z.buffer],{type:'application/zip'});
  }
  // 파일 → {data, get(이름, 형식)}. 내용이 상했으면 get이 오류를 낸다
  async function read(f){
    const bad=()=>new MoveError("This is not a data file exported from MoaReads, or it is damaged."),view=async(a,b)=>new DataView(await f.slice(a,b).arrayBuffer());
    const base=Math.max(0,f.size-65557),t=await view(base,f.size);let p=t.byteLength-22;while(p>=0&&t.getUint32(p,true)!==0x06054b50)p--;if(p<0)throw bad();
    const n=t.getUint16(p+10,true),size=t.getUint32(p+12,true),at=t.getUint32(p+16,true);if(at+size>f.size)throw bad();
    const d=await view(at,at+size),M=new Map();let q=0;
    for(let i=0;i<n;i++){if(q+46>size||d.getUint32(q,true)!==0x02014b50)throw bad();const l=d.getUint16(q+28,true),x=d.getUint16(q+30,true),c=d.getUint16(q+32,true);if(q+46+l>size)throw bad();
      M.set(new TextDecoder().decode(new Uint8Array(d.buffer,q+46,l)),{m:d.getUint16(q+10,true),c:d.getUint32(q+16,true),z:d.getUint32(q+20,true),o:d.getUint32(q+42,true)});q+=46+l+x+c}
    if(!M.has('moakit.json'))throw bad();
    const get=async(name,type='',on)=>{const e=M.get(name);if(!e||e.m!==0||e.o+30>f.size)throw bad();const h=await view(e.o,e.o+30);if(h.getUint32(0,true)!==0x04034b50)throw bad();const s=e.o+30+h.getUint16(26,true)+h.getUint16(28,true),b=f.slice(s,s+e.z,type);if(b.size!==e.z||await crc(b,on)!==e.c)throw bad();return b};
    let data;try{data=JSON.parse(await(await get('moakit.json')).text())}catch{throw bad()}
    if(data?.app!=='moakit')throw bad();if(!(data.v<=1))throw new MoveError("This file was made by a newer MoaReads. Update the app, then import again.");
    return{data,get,size:name=>M.get(name)?.z||0};
  }
  return{pack,read,safe,MoveError};
})();
