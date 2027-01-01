// 판 번호와, 복제한 판은 저절로 바뀌지 않는다는 안내. 번호는 build.py가 upd.js에서 옮겨 적는다. 새 판 확인 단추는 두지 않는다. 링크로 열면 늘 가장 새 판이 나온다
addEventListener('DOMContentLoaded',()=>{const at=document.querySelector('#adlg .legal');if(!at)return;const en=window.UILANG==='en',v='⟦완성도⟧ · ⟦판⟧',p=document.createElement('p'),b=document.createElement('b'),a=document.createElement('a');p.id='verline';
b.textContent=(en?'Beta ':'시험판 ')+v;a.href=window.MOA_URL||'https://claude.ai/artifact/9JucGW4vRUNTVwRHWc7ZdH';a.target='_blank';a.rel='noopener';a.textContent=en?'original link':'원래 링크';a.style.color='var(--sky)';
if(en)p.append(b,document.createElement('br'),'The ',a,' always opens the latest version. A copy in your own account does not update by itself. If the original link shows a newer number, duplicate it again. First save your files from the copy you have been using with Move my data.');
else p.append(b,document.createElement('br'),a,'는 열 때마다 가장 새 판이 나옵니다. 자기 계정으로 복제한 판은 저절로 바뀌지 않습니다. 원래 링크의 판 번호가 더 새것이면 다시 복제하십시오. 그 전에 쓰던 복제본에서 ‘자료 옮기기’로 자료를 받아 두십시오.');
at.before(p);const s=document.getElementById('stage');if(s)s.textContent=b.textContent});
