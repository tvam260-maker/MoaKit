// 첫 화면에서 프리뷰(설치형)와 문답판을 알린다
addEventListener('DOMContentLoaded',()=>{const e=document.getElementById('empty');if(!e)return;try{if(window.frameElement?.id==='wide')return}catch{}
const en=window.UILANG==='en',p=document.createElement('p');p.id='newer';p.style.cssText='grid-column:1/-1;margin:14px 0 0;padding:12px 14px;border-radius:12px;background:var(--bar);text-align:start;font-size:15px;line-height:1.7';
const a=(t,u)=>{const x=document.createElement('a');x.href=u;x.target='_blank';x.rel='noopener';x.textContent=t;x.style.cssText='color:var(--sky);font-weight:600';return x},S='https://tvam260-maker.github.io/MoaKit/',Q='https://claude.ai/artifact/RM8PzrdcRXHKSbzr161j8i';
if(en)p.append('To install the app and use it offline, open ',a('MoaReads Preview (installable)',S),'. To ask Claude or translate with Claude, use ',a('MoaReads Ask',Q),'. Before you switch, take your files with Move my data.');
else p.append('앱으로 설치해 인터넷 없이 쓰려면 ',a('모아글방 프리뷰(설치형)',S),'를, 클로드에게 묻거나 번역을 맡기려면 ',a('모아글방 문답',Q),'을 여십시오. 옮기기 전에 자료 옮기기로 자료를 받아 두십시오.');
const t=e.querySelector('.tag');t?t.after(p):e.prepend(p)});
