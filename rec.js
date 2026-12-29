// 녹음(시험판). PC 소리: 이용자가 브라우저의 공유 창에서 직접 고른 탭이나 화면의 소리만 녹음한다. 화면은 저장하지 않는다.
// 마이크: 폰이나 PC의 마이크로 회의, 강의, 자기 말을 녹음한다. 두 방식이 같은 자리에 적고 같은 순서로 저장한다.
// 녹음은 어디에도 전송하지 않고 이 브라우저 안에만 둔다. 보호된 소리를 풀거나 막힌 것을 우회하는 기능은 넣지 않는다.
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,M=window.moaSide;
const el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e};
const RATE=24000,MICRATE=16000,PART=RATE*20,MAX=4*3600; // 말소리에 알맞은 한 줄. PC 소리 24kHz, 마이크 16kHz(받아쓰기가 쓰는 값). 20~30초마다 저장하고, 네 시간에서 멈춘다
const hz=m=>m.rate||RATE; // 앞의 판이 남긴 녹음에는 rate가 없다
const two=n=>String(n).padStart(2,'0'),clock=s=>{s=Math.floor(s);return(s>=3600?Math.floor(s/3600)+':':'')+two(Math.floor(s/60)%60)+':'+two(s%60)};
const db=(mode,f)=>new Promise((ok,no)=>{const o=indexedDB.open('viewer',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onerror=()=>no(o.error);o.onsuccess=()=>{const t=o.result.transaction('kv',mode),x=f(t.objectStore('kv'));t.oncomplete=()=>{o.result.close();ok(x?.result)};t.onabort=t.onerror=()=>{o.result.close();no(t.error)}}});
const get=k=>db('readonly',s=>s.get(k)),put=(k,v)=>db('readwrite',s=>s.put(v,k)),wipe=m=>db('readwrite',s=>{for(let i=0;i<m.n;i++)s.delete('rec:'+i);s.delete('rec')});
const can=!!navigator.mediaDevices?.getDisplayMedia&&'AudioWorkletNode'in window&&(()=>{try{return top===self}catch{return false}})();
const canMic=!!navigator.mediaDevices?.getUserMedia&&'AudioWorkletNode'in window&&(()=>{try{return top===self}catch{return false}})();
const flag=v=>{try{v?localStorage.setItem('recon','1'):localStorage.removeItem('recon')}catch{}},trial=/\/rec\.html$/.test(location.pathname);
let R=null; // 녹음 중인 상태

const css=el('style');css.textContent=`#recb{grid-column:1/-1}#recm2{grid-column:1/-1}#empty>:is(#rech,#recm){grid-column:1/-1;order:1;min-height:56px;border-radius:16px}.sided #empty>:is(#rech,#recm){display:none}
#recbar{position:fixed;z-index:45;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:10px;align-items:center;max-width:calc(100% - 24px);padding:8px 8px 8px 16px;border:1px solid var(--line);border-radius:14px;background:var(--bar);box-shadow:0 8px 24px #0008}#recbar[hidden]{display:none}
#recbar i{flex:none;width:12px;height:12px;border-radius:50%;background:#ff5a4d}#recbar.off i{background:var(--sub)}#rect{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}#recw{font-size:14px;color:#ffd9a6;word-break:keep-all}#recw:empty{display:none}
#recl{flex:none;width:72px;height:8px;border-radius:4px;background:var(--bg);overflow:hidden}#recl b{display:block;height:100%;width:0;background:var(--sky)}#recbar button{padding:0 12px;font-size:15px}
#recd ol{margin:12px 0;padding-left:20px;font-size:15px;line-height:1.6}#recd p{margin-top:10px}#recd ul{margin:12px 0;padding-left:20px;font-size:15px;line-height:1.55}@media(max-width:520px){#recbar{flex-wrap:wrap;justify-content:center;width:calc(100% - 24px)}#recw:not(:empty){flex-basis:100%;text-align:center}}#recd .warn{color:#ffd9a6;font-weight:600}#recn{display:block;width:100%;height:44px;margin-top:6px;padding:0 12px;font:inherit;border:1px solid var(--line);border-radius:var(--r);background:var(--bg);color:var(--ink)}#recd label{display:block;margin-top:12px;font-size:15px}#recd button{margin-top:10px}`;
document.head.append(css);

const dlg=el('dialog');dlg.id='recd';dlg.setAttribute('aria-labelledby','rech2');document.body.append(dlg);
const bar=el('div');bar.id='recbar';bar.hidden=true;const dot=el('i'),time=el('span'),lev=el('span'),lb=el('b'),warn=el('span'),hold=el('button','',''),stopB=el('button','pick',T('멈추고 저장','Stop and save')),dk=el('button','',T('검은 화면','Dark screen'));dk.type='button';dk.id='recdk';time.id='rect';lev.id='recl';warn.id='recw';warn.setAttribute('role','status');lev.append(lb);hold.type=stopB.type='button';bar.append(dot,time,lev,warn,hold,dk,stopB);document.body.append(bar);
const btn=(t,f,c)=>{const b=el('button',c,t);b.type='button';b.addEventListener('click',f);return b},head=t=>{const h=el('h2','',t);h.id='rech2';return h},show=(...x)=>{dlg.replaceChildren(...x);if(!dlg.open)dlg.showModal()},shut=()=>dlg.close();

if(trial&&(can||canMic))flag(true); // 이 브라우저의 기본 화면에도 단추를 낸다
if(M&&(can||canMic||trial)){
  const put2=(t,f,a,h)=>{const x=btn(t,f),y=btn(t,f);x.id=a;y.id=h;document.querySelector('#side .stop')?.append(x);$('newnote').before(y)};
  if(can||!canMic)put2(T('PC 소리 녹음','Record PC audio'),()=>ask(false),'recb','rech');
  if(canMic)put2(T('마이크 녹음','Record with the microphone'),()=>ask(true),'recm2','recm');
  dk.addEventListener('click',()=>$('adark').click());document.addEventListener('visibilitychange',back);
  hold.addEventListener('click',()=>{if(!R)return;R.hold=!R.hold;R.quiet=0;R.base=0;draw()});stopB.addEventListener('click',()=>finish());
  addEventListener('beforeunload',e=>{if(R)e.preventDefault()});
  if(can||canMic)get('rec').then(async m=>{if(m?.n&&!await busy())rescue(m)}).catch(()=>{});
}

// 되살리지 않은 녹음이 있으면 그것부터 정하게 한다. 새 녹음은 같은 자리에 적으므로 그냥 시작하면 앞의 녹음을 덮는다
const LOCK='moakit-rec',busy=async()=>{try{return(await navigator.locks.query()).held.some(l=>l.name===LOCK)}catch{return false}};
// 녹음을 시작하기 전에 늘 보인다. 문구를 줄이거나 숨기지 않는다
const rules=mic=>{const u=el('ul','warn');for(const t of mic?[
  T('회의, 강의, 대화를 녹음할 때는 참여한 사람에게 먼저 알리고 동의를 받으십시오. 녹음을 금지하는 강의나 행사가 있습니다.','Before recording a meeting, class or conversation, tell everyone and get their consent. Some classes and events forbid recording.'),
  T('본인이 참여하지 않은 비공개 대화는 녹음하지 마십시오. 처벌받을 수 있습니다.','Do not record private conversations you are not part of. It may be a crime.'),
  T('녹음한 파일과 받아쓴 글을 남에게 주거나 인터넷에 올리기 전에 말한 사람의 허락을 받으십시오.','Get permission from the speakers before you share the recording or its text.'),
  T('무엇을 녹음하고 어떻게 쓰는지에 대한 책임은 쓰는 사람에게 있습니다.','You are responsible for what you record and how you use it.')]:[
  T('녹음할 권리가 있는 소리만 녹음하고 개인적으로만 쓰십시오. 녹음한 파일을 남에게 나누어 주거나 인터넷에 올리면 저작권 침해가 될 수 있습니다.','Record only what you have the right to record, for your own private use. Sharing the file or putting it online may infringe copyright.'),
  T('본인이 참여하지 않은 비공개 대화는 녹음하지 마십시오. 처벌받을 수 있습니다. 참여한 회의나 통화도 상대에게 먼저 알리십시오.','Do not record private conversations you are not part of. It may be a crime. For a meeting or call you are in, tell the others first.'),
  T('동영상과 음악 서비스에는 녹음을 금지하는 곳이 많습니다. 이용약관을 먼저 확인하십시오.','Many video and music services forbid recording. Check their terms first.'),
  T('무엇을 녹음하고 어떻게 쓰는지에 대한 책임은 쓰는 사람에게 있습니다.','You are responsible for what you record and how you use it.')])u.append(el('li','',t));return u};
async function ask(mic){
  if(R)return;last=!!mic;
  if(mic?canMic:can){if(await busy())return fail(T('다른 창에서 녹음하고 있습니다. 그 녹음을 마친 뒤 시작하십시오.','Another window is recording. Finish that recording first.'));const m=await get('rec').catch(()=>null);if(m?.n)return rescue(m,mic)}
  if(!(mic?canMic:can))return show(head(T('이 화면에서는 녹음할 수 없습니다','Recording is not available here')),el('p','',T('PC의 Chrome이나 Edge에서 이 주소를 직접 여십시오. 휴대폰에서는 되지 않습니다.','Open this address directly in Chrome or Edge on a computer. It does not work on phones.')),btn(T('닫기','Close'),shut));
  const d=new Date(),n=el('input'),l=el('label','',T('제목','Title')),o=el('ol');n.id='recn';n.type='text';n.maxLength=80;n.value=T('녹음','Recording')+` ${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())} ${two(d.getHours())}-${two(d.getMinutes())}`;l.append(n);
  for(const t of mic?[T('"녹음 시작"을 누르고 마이크를 허용합니다.','Press "Start recording" and allow the microphone.'),T('말하는 사람 가까이에 둡니다. 멀거나 시끄러우면 받아쓰기가 많이 틀립니다.','Keep the device near the speaker. Distance and noise cause many errors in the text.'),T('녹음하는 동안 화면을 켜 두고 이 앱을 띄워 둡니다. 화면을 가리려면 "검은 화면"을 누릅니다.','Keep the screen on and this app open while recording. Press "Dark screen" to black it out.')]:[T('"녹음 시작"을 누르면 브라우저가 공유할 곳을 묻습니다.','Press "Start recording". The browser asks what to share.'),T('소리가 나는 탭을 고르는 것이 가장 깨끗합니다. 다른 프로그램의 소리는 "전체 화면"을 고릅니다.','Choosing the tab that plays the sound is cleanest. For other programs, choose the entire screen.'),T('그 창에서 오디오 공유를 켭니다. 켜지 않으면 녹음되지 않습니다.','Turn on audio sharing in that window. Without it nothing is recorded.')])o.append(el('li','',t));
  show(head(mic?T('마이크 녹음','Record with the microphone'):T('PC 소리 녹음','Record PC audio')),l,o,rules(mic),
    el('p','',mic?T('소리는 이 브라우저 안에만 저장되며 전송되지 않습니다. 한 시간에 약 115MB를 씁니다.','The sound stays in this browser and is not sent anywhere. It takes about 115 MB an hour.'):T('화면은 저장하지 않습니다. 소리는 이 브라우저 안에만 저장되며, 한 시간에 약 170MB를 씁니다.','The picture is not saved. The sound stays in this browser and takes about 170 MB an hour.')),btn(T('녹음 시작','Start recording'),()=>start(n.value,mic),'pick'),btn(T('닫기','Close'),shut),...(trial?[]:[btn(T('녹음 단추 숨기기','Hide the record button'),()=>{flag(false);for(const i of['recb','rech','recm','recm2'])$(i)?.remove();shut()})]));
}
let last=false; // 마지막에 고른 방식(마이크이면 true)
const fail=t=>show(head(T('녹음하지 못했습니다','Could not record')),el('p','',t),btn(T('다시 하기','Try again'),()=>ask(last),'pick'),btn(T('닫기','Close'),shut));

// 소리를 한 줄로 섞어 16비트로 바꾸는 일꾼. 화면이 가려져 있어도 끊기지 않는다
const WORK=q=>`registerProcessor('rec',class extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(${q});this.n=0;this.p=0}process([I]){const N=I[0]?.length||128;for(let i=0;i<N;i++){let v=0;for(const c of I)v+=c[i];v=I.length?Math.max(-1,Math.min(1,v/I.length)):0;this.p=Math.max(this.p,Math.abs(v));this.b[this.n++]=v*32767;if(this.n===this.b.length){this.port.postMessage({b:this.b,p:this.p},[this.b.buffer]);this.b=new Int16Array(${q});this.n=0;this.p=0}}return true}})`;

async function start(title,mic){
  if(R)return;const m0=await get('rec').catch(()=>null);if(m0?.n)return rescue(m0,mic);if(R)return;const r=R={title:title.trim()||T('녹음','Recording'),n:0,len:0,buf:[],have:0,quiet:0,peak:0,hold:false,save:Promise.resolve(),mic:!!mic,rate:mic?MICRATE:RATE,base:0,lost:0};let s,ctx;
  const drop=()=>{s?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});r.free?.();R=null};
  try{
    ctx=r.ctx=new AudioContext({sampleRate:r.rate});
    s=r.stream=mic?await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:true}}):await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:1},audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},systemAudio:'include',selfBrowserSurface:'exclude'});
  }catch(e){drop();if(mic&&e.name==='NotAllowedError')return fail(T('마이크가 허용되지 않았습니다. 주소창 왼쪽의 단추나 휴대폰 설정의 앱 권한에서 이 앱의 마이크를 허용한 뒤 다시 하십시오.','The microphone was not allowed. Allow it for this app from the button beside the address or in your phone settings, then try again.'));if(mic&&e.name==='NotFoundError')return fail(T('마이크를 찾지 못했습니다.','No microphone was found.'));if(e.name==='NotAllowedError')return shut();console.error(e);return fail(T('브라우저가 소리 공유를 시작하지 못했습니다. 다시 시도하십시오.','The browser could not start sharing audio. Please try again.'))}
  const t=s.getAudioTracks()[0];if(!t){drop();return fail(T('소리가 공유되지 않았습니다. 공유 창에서 오디오 공유를 켠 뒤 다시 하십시오. 창 하나만 고르면 소리가 빠질 수 있으니 탭이나 전체 화면을 고르십시오.','No audio was shared. Turn on audio sharing in that window and try again. A single window may have no audio, so choose a tab or the entire screen.'))}
  try{
    const q=await navigator.storage?.estimate?.().catch(()=>null);if(q?.quota&&q.quota-q.usage<4e8)throw Object.assign(Error('space'),{space:true});navigator.storage?.persist?.().catch(()=>{});
    navigator.locks?.request(LOCK,()=>new Promise(k=>r.free=k)).catch(()=>{});
    await put('rec',{n:0,len:0,title:r.title,at:Date.now(),rate:r.rate});
    const u=URL.createObjectURL(new Blob([WORK(r.rate/4)],{type:'text/javascript'}));await ctx.audioWorklet.addModule(u);URL.revokeObjectURL(u);if(ctx.state!=='running')await ctx.resume();
    const w=new AudioWorkletNode(ctx,'rec',{numberOfInputs:1,numberOfOutputs:1});r.src=ctx.createMediaStreamSource(new MediaStream([t]));r.src.connect(w);w.connect(ctx.destination);w.port.onmessage=e=>R===r&&take(r,e.data);
  }catch(e){console.error(e);drop();return fail(e.space?T('저장 공간이 모자랍니다. 보관한 자료를 지운 뒤 다시 하십시오.','Not enough storage. Delete some kept files and try again.'):T('이 브라우저에서 녹음을 준비하지 못했습니다. 시크릿 창이면 보통 창에서 여십시오.','Could not prepare recording in this browser. If this is a private window, use a normal one.'))}
  for(const x of s.getTracks())x.addEventListener('ended',()=>R===r&&finish());
  shut();draw();if(mic)awake();
}
// 폰에서는 화면이 꺼지면 녹음이 끊길 수 있어 화면을 켜 둔다. 그래도 끊겼으면 빠진 길이를 알린다
async function awake(){try{const l=await navigator.wakeLock?.request('screen');if(R?.mic){R.lock?.release().catch(()=>{});R.lock=l}else l?.release()}catch{}}
function back(){const r=R;if(!r||document.hidden)return;if(r.mic)awake();if(r.ctx.state!=='running')r.ctx.resume().catch(()=>{});gap(r)}
function gap(r){if(r.hold||!r.base)return;const d=(Date.now()-r.base)/1000-r.len/r.rate;if(d>3){r.lost+=d;r.base=Date.now()-r.len/r.rate*1000}}
function take(r,m){
  if(r.hold||r.end)return;r.peak=m.p;if(r.base)gap(r);else r.base=Date.now()-(r.len+m.b.length)/r.rate*1000;r.quiet=m.p<.001?r.quiet+.25:0;r.buf.push(m.b);r.have+=m.b.length;r.len+=m.b.length;if(r.have>=PART)flush(r);draw();if(r.len/r.rate>=MAX)finish();
}
function flush(r){
  if(!r.have)return;const b=new Blob(r.buf),i=r.n++,len=r.len;r.buf=[];r.have=0;
  r.save=r.save.then(()=>db('readwrite',s=>{s.put(b,'rec:'+i);s.put({n:i+1,len,title:r.title,at:Date.now(),rate:r.rate},'rec')})).catch(e=>{console.error(e);if(!r.bad){r.bad=true;finish()}});
}
function draw(){
  const r=R;bar.hidden=!r;if(!r)return;bar.classList.toggle('off',r.hold);time.textContent=(r.hold?T('잠시 멈춤 ','Paused '):T('녹음 중 ','Recording '))+clock(r.len/r.rate);lb.style.width=r.hold?0:Math.min(100,Math.sqrt(r.peak)*100)+'%';
  dk.hidden=!r.mic;const lost=r.lost>3?T(`화면이 꺼지거나 다른 앱을 쓰는 사이 약 ${Math.round(r.lost)}초가 빠졌습니다. `,`About ${Math.round(r.lost)} seconds were lost while the screen was off or another app was open. `):'';
  warn.textContent=lost+(!r.hold&&r.quiet>=8?r.mic?T('소리가 들어오지 않습니다. 마이크가 가려졌거나 다른 앱이 쓰고 있는지 확인하십시오.','No sound is coming in. Check that the microphone is not covered or used by another app.'):T('소리가 들어오지 않습니다. 재생 중인지, 오디오 공유를 켰는지 확인하십시오.','No sound is coming in. Check that it is playing and that audio sharing is on.'):'');hold.textContent=r.hold?T('이어서 녹음','Resume'):T('잠시 멈춤','Pause');
}
// WAV 파일로 묶는다. 조각을 이어 붙이기만 하므로 긴 녹음도 메모리를 쓰지 않는다
function wav(parts,title,at,rate){
  const n=parts.reduce((a,b)=>a+b.size,0),v=new DataView(new ArrayBuffer(44)),w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');v.setUint32(4,n+36,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n,true);
  return new File([v,...parts],title.replace(/[\\/:*?"<>|]/g,' ').replace(/\s+/g,' ').trim()+'.wav',{type:'audio/wav',lastModified:at});
}
async function finish(){
  const r=R;if(!r||r.end)return;r.end=true;stopB.disabled=hold.disabled=true;
  if(!r.bad)flush(r);r.stream.getTracks().forEach(t=>t.stop());r.ctx.close().catch(()=>{});r.lock?.release().catch(()=>{});await r.save;r.free?.();R=null;stopB.disabled=hold.disabled=false;draw();
  const m=await get('rec').catch(()=>null);if(!m?.n||m.len<hz(m)){if(m)await wipe(m).catch(()=>{});return fail(T('녹음된 소리가 거의 없습니다.','Almost nothing was recorded.'))}
  await hand(m,r.bad,r.lost);
}
async function parts(m){const p=[];for(let i=0;i<m.n;i++){const b=await get('rec:'+i);if(b)p.push(b)}return p}
// 녹음을 앱에서 열고 "보관"에 넣는다. 보관이 끝난 뒤에야 임시 조각을 지운다
async function hand(m,cut,lost){
  const f=wav(await parts(m),m.title,m.at,hz(m)),st=el('p','',T('보관하는 중…','Saving…')),down=btn(T('파일로 저장 (WAV)','Save as a file (WAV)'),()=>{const a=el('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)});
  show(head(T('녹음을 마쳤습니다','Recording finished')),el('p','',`${f.name.replace(/\.wav$/,'')} · ${clock(m.len/hz(m))} · ${Math.max(1,Math.round(f.size/1e6))}MB`+(cut?T(' · 저장 공간이 모자라 여기에서 멈췄습니다.',' · Stopped here because storage ran out.'):'')+(lost>3?T(` · 약 ${Math.round(lost)}초가 빠졌습니다.`,` · About ${Math.round(lost)} seconds are missing.`):'')),st,btn(T('글로 받아쓰기','Turn into text'),()=>{shut();$('tbtn').click()},'pick'),down,btn(T('닫기','Close'),shut));
  await M.open([f]);if(M.now!==f){st.textContent=T('앱에서 열지 못했습니다. 파일로 저장하십시오.','Could not open it here. Save it as a file.');return}
  $('keep').click();for(let i=0;i<240&&!M.D?.kept&&M.now===f;i++)await new Promise(x=>setTimeout(x,250));
  if(M.D?.kept){await wipe(m).catch(()=>{});st.textContent=T('"보관한 오디오·동영상"에 넣었습니다. 다 쓴 뒤에는 거기에서 지우십시오.','Added to your kept audio. Delete it there when you no longer need it.')}
  else st.textContent=T('앱 안에 보관하지 못했습니다. 파일로 저장하십시오. 이 화면을 다시 열면 녹음을 되살릴 수 있습니다.','Could not keep it in the app. Save it as a file. Reopen this page to recover the recording.');
}
function rescue(m,next){const first=next!==undefined;
  show(head(T('마치지 못한 녹음이 있습니다','There is an unfinished recording')),el('p','',`${m.title} · ${clock(m.len/hz(m))}`),...(first?[el('p','warn',T('새로 녹음하려면 이 녹음을 먼저 되살리거나 지우십시오.','Recover or delete this recording before starting a new one.'))]:[]),btn(T('되살리기','Recover'),()=>hand(m),'pick'),btn(T('지우기','Delete'),async()=>{await wipe(m).catch(()=>{});shut();if(first)ask(next)}),btn(T('닫기','Close'),shut));
}
