// 화면 언어: 직접 고른 언어가 먼저이고, 없으면 기기 언어가 한국어일 때만 한국어, 나머지는 영어
(()=>{let l='';try{l=localStorage.getItem('uilang')||''}catch{}if(!l)l=(/^lang:(ko|en)$/.exec(window.name)||[])[1]||'';
if(l!=='ko'&&l!=='en')l=/^ko\b/i.test((navigator.languages||[])[0]||navigator.language||'ko')?'ko':'en';
window.UILANG=l;if(l==='en'){const h=document.documentElement;h.lang='en';h.classList.add('en','tr');setTimeout(()=>h.classList.remove('tr'),4000)}})();
