window.moa.seek=t=>{if(isV()){D.media.currentTime=t;D.media.play().catch(()=>{})}};
// 그림으로 묻기(ask.js): 지금 화면에 해당하는 조각을 캔버스로 만들어 줄 뿐 아무것도 보내지 않는다
const askRect=m=>{const q=m.getBoundingClientRect(),w=m.videoWidth,h=m.videoHeight;if(!w)return q;const k=Math.min(q.width/w,q.height/h);return new DOMRect(q.left+(q.width-w*k)/2,q.top+(q.height-h*k)/2,w*k,h*k)};
const askFit=(c,max)=>{const k=Math.min(1,max/Math.max(c.width,c.height)),[o,x]=blank(c.width*k,c.height*k);x.imageSmoothingQuality='high';x.drawImage(c,0,0,o.width,o.height);return o};
// 폰에서는 재생하기 전의 동영상에 그림이 없을 수 있다. 아주 조금 옮겨 장면을 불러온다
const askReady=async()=>{const v=D.media;if(v.readyState>1&&(v.played.length||v.askOk))return;v.askOk=true;await new Promise(ok=>{const t=setTimeout(ok,4000);v.addEventListener('seeked',()=>{clearTimeout(t);ok()},{once:true});v.currentTime=Math.min(v.currentTime+.01,v.duration||1)});if(v.readyState<2)throw Error('video')};
Object.assign(window.moa,{
  aud:()=>isV()&&!!D.snd,time:()=>isV()?D.media.currentTime:0,dur:()=>isV()?D.media.duration:0,clock,pause(){if(isV())D.media.pause()},ab:()=>isV()&&ab.a!=null&&ab.b!=null?{a:ab.a,b:ab.b}:null,
  cut:(a,b)=>!isV()||!T?.cues.length?'':T.cues.filter(c=>c.e>=a&&c.s<=b).map(c=>`[${clock(c.s)}] ${c.t}`).join('\n'),
  async shot(){if(isV())await askReady();const c=isV()?fromMedia(D.media):(await grab(hereBox()))[0];return c?askFit(c,1600):null},
  // 화면에 그린 선 → {part: 그 부분, whole: 선을 그려 넣은 전체, n: 쪽}. 그 자리에 그림이 없으면 null
  async loop(pts){
    const X=pts.map(p=>p[0]),Y=pts.map(p=>p[1]),l=Math.min(...X),t=Math.min(...Y),r=Math.max(...X),b=Math.max(...Y),e=Math.max(r-l,b-t)*.05,area={left:l-e,top:t-e,right:r+e,bottom:b+e};
    const best=L=>L.map(x=>[x,meet(x.getBoundingClientRect(),area)?.area||0]).sort((a,b)=>b[1]-a[1]).find(x=>x[1]>0)?.[0];let q,n=1,job2;
    if(isV()){await askReady();q=askRect(D.media);job2=[fromMedia(D.media,area),fromMedia(D.media)]}
    else{const box=best(mode==='read'?[...text.children]:V.map(v=>v.box));if(!box)return null;n=V[box.dataset.i]?.n||+box.dataset.n||1;
      if(isPdf()&&mode!=='read'){q=box.getBoundingClientRect();job2=[grab(box,area).then(x=>x[0]),grab(box).then(x=>x[0])]}
      else{const m=best([...box.querySelectorAll('img')].filter(i=>i.naturalWidth));if(!m)return null;q=askRect(m);job2=[fromMedia(m,area),fromMedia(m)]}}
    const[p,w]=await Promise.all(job2);if(!p||!w)return null;const c=askFit(w,1600),x=c.getContext('2d');x.lineWidth=Math.max(4,c.width/150);x.lineJoin='round';x.strokeStyle='#ff2d6f';x.beginPath();for(const a of pts)x.lineTo((a[0]-q.left)/q.width*c.width,(a[1]-q.top)/q.height*c.height);x.closePath();x.stroke();
    return{part:askFit(p,1400),whole:c,n};
  },
  // 동영상의 a~b초에서 고르게 n장면. 보던 화면은 그대로 두고 따로 연 동영상에서 뽑는다
  async frames(a,b,n,on,alive){
    const d=D,v=el('video'),out=[],w=(ev,s)=>new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('timeout')),s*1000);v.addEventListener(ev,()=>{clearTimeout(t);ok()},{once:true});v.addEventListener('error',()=>{clearTimeout(t);no(Error('video'))},{once:true})});
    v.muted=true;v.playsInline=true;v.preload='auto';try{const p=w('loadeddata',15);v.src=d.media.currentSrc||d.media.src;v.load();await p;
      for(let i=0;i<n;i++){if(D!==d||!alive())return null;const t=a+(b-a)*(i+.5)/n,s=w('seeked',10);v.currentTime=t;try{await s}catch(e){if(e.message==='video')throw e;continue}const k=Math.min(1,Math.sqrt(36e4/(v.videoWidth*v.videoHeight))),[c,x]=blank(v.videoWidth*k,v.videoHeight*k);x.drawImage(v,0,0,c.width,c.height);out.push({t,c});on(i+1,n)}
      return out}finally{v.removeAttribute('src');v.load()}
  }
});
