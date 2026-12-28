// 파일 고르는 창을 기다리는 동안의 안내. 창은 기기가 띄우므로 그 위에는 적을 수 없고, 뜨기 전과 닫힌 뒤에만 알린다. 두 언어를 함께 담는다
// 창이 닫힌 뒤 브라우저가 파일을 넘겨줄 때까지는 앱이 아무것도 받지 못한다. 그 사이에 멈춘 것처럼 보이지 않게 한다
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,S=window.moaSave;
const inWide=(()=>{try{return window.frameElement?.id==='wide'}catch{return false}})();
if(!inWide&&S){
  const a=document.querySelector('#empty>label[for=file]');
  if(a&&/Android/i.test(navigator.userAgent)){const p=document.createElement('p');p.id='waitn';p.textContent=T('파일 목록이 나오는 데 몇 초 걸릴 수 있습니다. 비어 보여도 잠시 기다려 주세요.','The file list can take a few seconds to appear. If it looks empty, please wait.');p.style.cssText='order:0;margin:0;font-size:14px;line-height:1.5;justify-self:center;text-wrap:balance';a.after(p)}
  let on=null,away=false,text='',t1=0,t2=0; // on: 누른 입력 칸, away: 창이 떠서 이 화면을 떠났나, text: 지금 보인 안내
  const end=()=>{clearTimeout(t1);clearTimeout(t2);on=null;away=false;if(text&&$('msg').textContent===text)S.say('');text=''};
  const left=()=>{if(on)away=true},back=()=>{if(!on||!away||document.hidden||text)return;clearTimeout(t1);
    // 고르지 않고 닫았으면 곧바로 cancel이 온다. 잠깐 기다려 안내가 깜빡이지 않게 한다
    t1=setTimeout(()=>{if(!on||document.hidden)return;text=on.webkitdirectory?T('폴더의 파일을 받는 중입니다. 파일이 많으면 오래 걸립니다. 기다려 주세요…','Receiving the files in the folder. This can take a while if there are many. Please wait…'):T('파일을 받는 중입니다. 기다려 주세요…','Receiving the file. Please wait…');S.say(text,true);t2=setTimeout(end,90000)},300)}; // cancel을 보내지 않는 옛 브라우저에서 안내가 남지 않게 한다
  const mine=e=>e.target instanceof HTMLInputElement&&e.target.matches('#file,#dir,#sdir,[data-wait]');
  addEventListener('click',e=>{if(mine(e)){end();on=e.target}},true);
  // 앱보다 먼저 받아 안내를 지운다. 그 뒤의 "여는 중…"은 앱이 적는다
  for(const n of['change','cancel'])addEventListener(n,e=>{if(mine(e))end()},true);
  addEventListener('blur',left);addEventListener('focus',back);document.addEventListener('visibilitychange',()=>document.hidden?left():back());
}
