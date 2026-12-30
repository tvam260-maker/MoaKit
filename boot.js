// 화면 언어: 직접 고른 언어가 먼저이고, 없으면 기기 언어가 한국어일 때만 한국어, 나머지는 영어
(()=>{let l='';try{l=localStorage.getItem('uilang')||''}catch{}if(!l)l=(/^lang:(ko|en)$/.exec(window.name)||[])[1]||'';
if(l!=='ko'&&l!=='en')l=/^ko\b/i.test((navigator.languages||[])[0]||navigator.language||'ko')?'ko':'en';
window.UILANG=l;if(l==='en'){const h=document.documentElement;h.lang='en';h.classList.add('en','tr');setTimeout(()=>h.classList.remove('tr'),4000)}})();

// 화면 글꼴: 첫 그림을 늦추지 않게 나중에 붙인다. 받지 못하면 기기 글꼴로 보인다
for(const u of['IBM+Plex+Sans+KR:wght@400;500;600&display=swap','Gowun+Batang:wght@700&text='+encodeURIComponent('모아글방MoaReads')+'&display=swap']){const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+u;document.head.append(l)}
