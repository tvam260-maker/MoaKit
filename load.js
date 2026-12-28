// 녹음 단추(rec.js)는 녹음 시험판(rec.html)을 한 번 연 브라우저에서만 기본 화면에도 나온다
// qcopy.js, shelf.js, marks.js, aloud.js, pairbox.js, zipbox.js, savedir.js, wait.js, shot.js, guard.js, upd.js는 두 언어를 함께 담은 파일이다
// 언어에 맞는 코드를 순서대로 불러온다. 한국어 파일을 고치면 en/의 같은 파일도 함께 고친다. 어긋나면 tests/check.py가 알린다
(()=>{const en=window.UILANG==='en',d=en?'en/':'',pwa=document.currentScript.dataset.pwa,rec=document.currentScript.dataset.rec||pwa&&(()=>{try{return localStorage.getItem('recon')==='1'}catch{return false}})(),b=document.getElementById('langb');
if(b){b.textContent=en?'한국어':'English';b.lang=en?'ko':'en';b.addEventListener('click',()=>{const l=en?'ko':'en';try{localStorage.setItem('uilang',l)}catch{window.name='lang:'+l}location.reload()})}
if(en&&pwa)document.querySelector('link[rel=manifest]')?.setAttribute('href','manifest-en.webmanifest');
const S=(en?['ui.js']:[]).concat(['parser.js','xlsx.js','pptx.js','epub.js','web.js','sub.js','emb.js','aud.js']),M=['app.js','qcopy.js','shelf.js','marks.js','side.js','aloud.js','pairbox.js','zipbox.js','savedir.js','wait.js','shot.js','guard.js'].concat(pwa?['pwa.js','upd.js']:[],rec?['rec.js']:[]);
document.write(S.map(f=>`<script src="${d+f}"><\/script>`).join('')+M.map(f=>`<script type="module" src="${(/^(qcopy|shelf|marks|side|aloud|pairbox|zipbox|savedir|wait|shot|guard|rec|upd)/.test(f)?'':d)+f}"><\/script>`).join(''));
// 위 방식이 막힌 곳에서는 하나씩 붙인다
addEventListener('DOMContentLoaded',()=>{if(typeof Hwp!=='undefined')return;for(const f of[...S,...M]){const e=document.createElement('script');if(M.includes(f))e.type='module';e.async=false;e.src=(/^(qcopy|shelf|marks|side|aloud|pairbox|zipbox|savedir|wait|shot|guard|rec|upd)/.test(f)?'':d)+f;document.body.append(e)}})})();
