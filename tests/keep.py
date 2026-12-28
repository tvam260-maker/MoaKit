"""저장 자료 유지 시험: 앞의 판에서 남긴 자료가 새 판을 받은 뒤에도 내용까지 그대로 있고, 새 판에서 열리는지 본다.
python3 tests/keep.py                 바로 앞의 판과 가장 오래된 판에서 지금 폴더의 코드로
python3 tests/keep.py v2026-12-27.3   그 판에서 지금 폴더의 코드로(여러 개 적을 수 있다)
python3 tests/keep.py --고장           일부러 고장 낸 코드를 잡아내는지 본다. 이 시험을 고쳤을 때 한다
되돌아가는 쪽은 tests/back.py가 본다. 실제 폰의 저장 공간과 설치한 앱은 tests/점검표.md를 보고 사람이 확인한다"""
import asyncio,sys,re,io,json,math,struct,shutil,subprocess,pathlib,tempfile,threading,http.server
from playwright.async_api import async_playwright
R=pathlib.Path(__file__).resolve().parent.parent;F=R/'tests/files';T=pathlib.Path(tempfile.mkdtemp());LIVE=T/'live'
sys.path.insert(0,str(R));import release

# ---- 판 고르기
def git(*a):return subprocess.run(['git',*a],cwd=R,capture_output=True,check=True).stdout
def editions():
    """새것부터 [(이름, 커밋)]. 이름표가 없는 사본에서도 되도록 커밋 제목에서 찾는다"""
    L=[(m[1],h)for h,_,s in(l.partition(' ')for l in git('log','--format=%H %s').decode().split('\n'))if(m:=re.match(r'(v\d{4}-\d\d-\d\d(?:\.\d+)?) ',s))]
    return L+[(k,h)for k,h in reversed(release.OLD.items())if k not in dict(L)]
VER=lambda s:re.search(r"VERSION='([^']*)'",s)[1]
def put(rev=None,edit=(),name='broken'):
    """rev의 파일을 서버에 올린다. 없으면 지금 폴더의 것. edit: [(파일, 앞, 뒤)]로 바꾸어 올리고 판 번호를 name으로 한다"""
    N=T/'next';shutil.rmtree(N,ignore_errors=True);N.mkdir()
    if rev:subprocess.run(['tar','x','-C',str(N)],input=git('archive',rev),check=True)
    else:
        for f in git('ls-files','-z').decode().split('\0'):
            if f and(R/f).is_file():(N/f).parent.mkdir(parents=True,exist_ok=True);shutil.copy(R/f,N/f)
    for f,a,b in edit:
        s=(N/f).read_text(encoding='utf-8');assert a in s,f'고장 낼 자리를 찾지 못했습니다: {f} {a[:50]}';(N/f).write_text(s.replace(a,b),encoding='utf-8')
    if edit:p=N/'sw.js';s=p.read_text(encoding='utf-8');p.write_text(s.replace(VER(s),name),encoding='utf-8')
    shutil.rmtree(LIVE,ignore_errors=True);N.rename(LIVE)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a):super().__init__(*a,directory=str(LIVE))
    def log_message(s,*a):pass
    def send_head(s):del s.headers['If-Modified-Since'];return super().send_head() # 파일의 옛 날짜 때문에 '바뀌지 않음'으로 답하지 않게
    def end_headers(s):s.send_header('Cache-Control','no-cache');super().end_headers()
SV=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=SV.serve_forever,daemon=True).start();U=f'http://localhost:{SV.server_port}/'

# ---- 저장된 것을 모두 읽는다. Blob은 크기와 지문으로 바꾼다
ALL="""async()=>{const O={},hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const flat=async v=>{if(v instanceof Blob)return{blob:v.size,type:v.type,sum:hex(await crypto.subtle.digest('SHA-256',await v.arrayBuffer()))};if(ArrayBuffer.isView(v)||v instanceof ArrayBuffer)return{bytes:hex(await crypto.subtle.digest('SHA-256',v))};
  if(Array.isArray(v))return Promise.all(v.map(flat));if(v&&typeof v==='object'){const o={};for(const k of Object.keys(v).sort())o[k]=await flat(v[k]);return o}return v===undefined?null:v};
for(const{name}of await indexedDB.databases()){const d=await new Promise((ok,no)=>{const r=indexedDB.open(name);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  for(const s of d.objectStoreNames){const[K,V]=await new Promise((ok,no)=>{const t=d.transaction(s),o=t.objectStore(s),k=o.getAllKeys(),v=o.getAll();t.oncomplete=()=>ok([k.result,v.result]);t.onerror=()=>no(t.error)});for(const[i,k]of K.entries())if(V[i]!=null)O[name+' › '+k]=await flat(V[i])}d.close()}
for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);O['localStorage › '+k]=localStorage.getItem(k)}return O}"""
# 이용자가 만든 것이 아니라 앱이 다시 만들 수 있는 것. 바뀌거나 없어져도 된다
REMAKE=re.compile(r'^(viewer › (txt:|mpart)|moa-pair › t:|localStorage › (bk0|t)$)')
def lost(a,b):
    """a에 있던 것 가운데 b에서 없어지거나 달라진 것. 새로 생긴 것은 괜찮다"""
    o=[]
    for k,v in a.items():
        if REMAKE.match(k)or b.get(k)==v:continue
        o.append(f'없어짐: {k}'if k not in b else f'달라짐: {k}\n      앞: {json.dumps(v,ensure_ascii=False)[:160]}\n      뒤: {json.dumps(b[k],ensure_ascii=False)[:160]}')
    return o

# ---- 앞의 판에서 자료 남기기: 되도록 이용자가 누르는 단추로 한다
MD='# 돈오와 점수\n\n첫 문장이다. 둘째 문장이다.\n\n표시할 문단이다.\n';NOTE='판이 바뀌어도 남아야 할 글\n둘째 줄 頓悟漸修'
def wav(sec=3,hz=8000):
    b=b''.join(struct.pack('<h',int(3000*math.sin(i/9)))for i in range(sec*hz));return b'RIFF'+struct.pack('<I',36+len(b))+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,hz,hz*2,2,16)+b'data'+struct.pack('<I',len(b))+b
def mk(n,b):p=T/n;p.write_bytes(b if isinstance(b,bytes)else b.encode());return p
async def ready(p):await p.wait_for_function('window.moaShelf&&window.moaPair&&window.moaMark');await p.wait_for_timeout(500)
async def load(p,f):await p.set_input_files('#file',str(f));await p.wait_for_function('n=>moa.state().key&&moa.state().name===n',arg=f.name,timeout=20000);await p.wait_for_timeout(400)
async def home(p):await p.reload();await ready(p) # 옛 판에는 '첫 화면' 단추가 늘 있지 않아 다시 연다
async def frame(p):
    for _ in range(150):
        f=next((x for x in p.frames if'pair.html'in x.url),None)
        if f and await f.evaluate('!!window.pairApi'):return f
        await p.wait_for_timeout(100)
    raise AssertionError('번역 대조 화면이 열리지 않습니다')
async def seed(p):
    # 보관한 문서와, 문질러 칠한 표시와 메모
    await load(p,mk('글.md',MD));await p.click('#dkeep');await p.wait_for_function("moaShelf.docs.some(d=>d.name==='글.md')")
    await p.click('#mark');b=await p.evaluate("(()=>{const w=document.createTreeWalker(document.querySelector('main'),4);let n;while(n=w.nextNode())if(n.data.includes('표시할')){const r=new Range();r.selectNodeContents(n);const b=r.getBoundingClientRect();return[b.left+2,b.top+b.height/2,b.right-2]}})()")
    await p.mouse.move(b[0],b[1]);await p.mouse.down();await p.mouse.move((b[0]+b[2])/2,b[1],steps=4);await p.mouse.move(b[2],b[1],steps=4);await p.mouse.up();await p.wait_for_function('moaMark.list.length===1',timeout=5000)
    await p.evaluate("moaMark.memo(moaMark.list[0].id,'판을 넘어갈 메모')");await home(p)
    # 보관한 PDF와 읽던 쪽
    await load(p,F/'long.pdf');await p.click('#dkeep');await p.wait_for_function("moaShelf.docs.some(d=>d.name==='long.pdf')");await p.evaluate('moa.go(3)');await p.wait_for_timeout(1500);await home(p)
    # 저장하지 않은 수정
    await load(p,F/'a.hwpx');await p.click('#edit');await p.wait_for_selector('#elist>p');await p.locator('#elist>p').first.click();await p.locator('#elist textarea').fill('저장 전에 고친 글');await p.click('#eclose');await p.wait_for_timeout(600);await home(p)
    # 새 글
    await p.click('#newnote');await p.fill('#enote',NOTE);await p.wait_for_timeout(1300);await p.click('#eclose');await p.wait_for_timeout(500)
    # 보관한 소리와 받아쓴 글(음성 인식은 돌리지 않고 결과만 앱의 저장 함수로 적는다), 다시 볼 장면
    await load(p,mk('소리.wav',wav()));await p.click('#keep');await p.wait_for_function("document.getElementById('keep').textContent==='보관됨'")
    await p.evaluate("moaShelf.idb('asr:'+moa.state().key,{name:'소리.wav',dur:3,t:3,cues:[{s:0,e:1.5,t:'받아쓴 첫 줄'},{s:1.5,e:3,t:'받아쓴 둘째 줄'}],lang:'ko',model:'시험',done:true,at:1})");await home(p)
    # 번역 대조 작업
    await p.click('#pairb');f=await frame(p);await f.set_input_files('#fsrc',str(mk('원문.md','One day.\n\nTwo days.\n')));await f.set_input_files('#ftr',str(mk('번역.md','하루가 갔다.\n\n이틀이 갔다.\n')));await f.click('#start');await f.wait_for_selector('.row');await p.wait_for_timeout(900)
    # 마치지 못한 녹음: 그 판의 녹음 기능으로 녹음하다가 끊는다. 소리는 높이가 계속 변해 조각의 차례가 바뀌면 드러난다
    await p.evaluate("localStorage.setItem('recon','1')");await home(p);await p.wait_for_selector('#rech')
    await p.evaluate("()=>{const c=new AudioContext(),d=c.createMediaStreamDestination(),o=c.createOscillator();o.frequency.setValueAtTime(200,c.currentTime);o.frequency.linearRampToValueAtTime(2000,c.currentTime+20);o.connect(d);o.start();navigator.mediaDevices.getDisplayMedia=async()=>d.stream}")
    await p.click('#rech');await p.fill('#recn','끊긴 녹음');await p.locator('#recd button',has_text='녹음 시작').click()
    for _ in range(150):
        if(await p.evaluate(REC))[0]>=3:break
        await p.wait_for_timeout(200)
    else:raise AssertionError('시험 녹음이 되지 않습니다')
    # 설정
    await p.evaluate("localStorage.setItem('subk','1.4');localStorage.setItem('olang','eng')")
CUT=[('rec.js','PART=RATE*20','PART=RATE*1')] # 자료를 남기는 판에서만: 조각을 20초가 아니라 1초마다 적어 시험을 줄인다
# [조각 수, 이은 소리의 지문, 이은 소리의 크기]
REC="""async()=>{const d=await new Promise(k=>{const r=indexedDB.open('viewer');r.onsuccess=()=>k(r.result)}),g=k=>new Promise(o=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>o(q.result)}),m=await g('rec'),L=[];for(let i=0;i<(m?.n||0);i++)L.push(await g('rec:'+i));d.close();
const b=new Blob(L),h=await crypto.subtle.digest('SHA-256',await b.arrayBuffer());return[L.length,[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join(''),b.size]}"""
# 되살려 보관한 WAV에서 머리 44바이트를 뺀 소리의 [지문, 크기]
KEPT="""async()=>{const k=(await moaShelf.idb('tunes')).find(k=>k.name.includes('끊긴 녹음')),b=(await moaShelf.idb(k.pre+0)).slice(44),h=await crypto.subtle.digest('SHA-256',await b.arrayBuffer());return[[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join(''),b.size]}"""
NEED={'녹음 정보':r'viewer › rec$','녹음 조각':r'viewer › rec:2$','보관한 문서':r'viewer › docs$','문서 사본':r'viewer › d[0-9a-f]{8}','저장 전 수정':r'viewer › draft','새 글':r'viewer › notes$','소리 목록':r'viewer › tunes$','소리 사본':r'viewer › m\d+:0$','받아쓴 글':r'viewer › asr:','번역 대조':r'moa-pair › p:','표시와 메모':r'localStorage › mark:','읽던 위치':r'localStorage › pos$','설정':r'localStorage › subk$'}

# ---- 새 판에서 이용자가 보는 화면으로 확인하기
async def look(p,rec):
    """[(무엇, 까닭)] 새 판에서 보이지 않는 것. 하나가 틀려도 나머지를 마저 본다"""
    bad=[]
    async def see(n,f):
        try:
            await p.reload();await ready(p)
            if f is not cut:await p.evaluate("document.getElementById('recd')?.close()") # 되살리지 못한 녹음의 안내가 다른 확인을 가리지 않게
            r=await asyncio.wait_for(f(),25);assert r is not False,'보이지 않습니다'
        except Exception as e:bad.append(f'{n}: {(str(e).splitlines()or[type(e).__name__])[0][:160]}')
    async def shelf(n):await p.get_by_role('button',name=n).first.click(timeout=5000);await p.wait_for_function('n=>moa.state().name===n',arg=n,timeout=15000);await p.wait_for_timeout(500)
    text="moa.all().then(l=>l.map(x=>x.t).join(' '))"
    async def cut():
        await p.locator('#recd button',has_text='되살리기').click(timeout=5000);await p.wait_for_function("document.getElementById('recd').textContent.includes('에 넣었습니다')",timeout=15000)
        assert await p.evaluate(KEPT)==rec[1:],'되살린 소리가 녹음한 조각을 이은 것과 다릅니다';assert(await p.evaluate(REC))[0]==0,'보관한 뒤에도 임시 조각이 남았습니다'
    async def md():
        await shelf('글.md');assert'둘째 문장'in await p.evaluate(text),'본문이 다릅니다'
        m=await p.evaluate("moaMark.list.map(m=>[m.t||m.q,m.memo])");assert len(m)==1 and'표시할'in m[0][0]and m[0][1]=='판을 넘어갈 메모',f'표시가 다릅니다 {m}'
        assert await p.evaluate("CSS.highlights.get('mark')?.size===1"),'표시가 화면에 칠해지지 않습니다'
    async def pdf():
        await shelf('long.pdf');assert'돈오점수'in await p.evaluate(text),'본문이 다릅니다';await p.wait_for_function('moa.state().here===3',timeout=5000)
    async def draft():
        await load(p,F/'a.hwpx');await p.click('#edit');await p.wait_for_selector('#elist>p');assert await p.locator('#edr').is_visible(),'이어서 고치겠느냐고 묻지 않습니다';await p.click('#edry');await p.wait_for_timeout(500);assert'저장 전에 고친 글'in await p.inner_text('#elist'),'고친 글이 없습니다'
    async def note():await p.get_by_role('button',name='판이 바뀌어도').first.click(timeout=5000);await p.wait_for_timeout(500);assert await p.input_value('#enote')==NOTE,'글이 다릅니다'
    async def tune():
        await p.locator('#tlist .dgo',has_text='소리').first.click(timeout=5000);await p.wait_for_function("moa.state().name.includes('소리')&&moaSide.T",timeout=10000);c=await p.evaluate('moaSide.T.cues.map(c=>c.t)');assert c==['받아쓴 첫 줄','받아쓴 둘째 줄'],f'받아쓴 글이 다릅니다 {c}'
    async def pair():
        w=await p.evaluate("moaPair.dump().then(d=>d.list.map(x=>Object.values(x.p.S).map(s=>s.t)))");assert len(w)==1 and'이틀이 갔다.'in w[0],f'작업이 다릅니다 {w}'
    for n,f in(('마치지 못한 녹음',cut),('보관한 글과 표시, 메모',md),('보관한 PDF와 읽던 쪽',pdf),('저장 전 수정',draft),('새 글',note),('보관한 소리와 받아쓴 글',tune),('번역 대조 작업',pair)):await see(n,f)
    return bad

async def once(pw,old,edit=()):
    """old에서 자료를 남기고 새 판으로 바꾼 뒤 어긋난 것을 돌려준다"""
    b=await pw.chromium.launch();c=await b.new_context(locale='ko-KR',viewport={'width':390,'height':800});p=await c.new_page();err=[];p.on('dialog',lambda d:asyncio.ensure_future(d.accept()))
    try:
        put(old,CUT,'seed');await p.goto(U);await p.wait_for_function('navigator.serviceWorker.controller',timeout=60000);await p.reload();await ready(p);await seed(p)
        await p.reload();await ready(p);a=await p.evaluate(ALL);rec=await p.evaluate(REC)
        miss=[n for n,r in NEED.items()if not any(re.search(r,k)for k in a)];assert not miss,f'시험이 자료를 남기지 못했습니다: {miss}' # 빈 자료를 견주고 통과하지 않게
        put(None,edit);want='app-'+VER((LIVE/'sw.js').read_text(encoding='utf-8'));p.on('pageerror',lambda e:err.append(str(e)))
        await p.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update())')
        for _ in range(300):
            if await p.evaluate("caches.keys().then(k=>k.filter(x=>x.startsWith('app-')).join())")==want:break
            await p.wait_for_timeout(200)
        else:raise AssertionError('새 판으로 바뀌지 않았습니다')
        bad=[]
        try:await p.reload();await ready(p)
        except Exception:return len(a),['새 판이 열리지 않습니다 '+' '.join(err)[:200]]
        for _ in range(2):bad+=[x for x in lost(a,await p.evaluate(ALL))if x not in bad];await p.reload();await ready(p) # 두 번째 열 때 지우는 것도 본다
        return len(a),bad+await look(p,rec)+['화면 오류: '+e[:200]for e in dict.fromkeys(err)]
    finally:await b.close()

# 일부러 낸 고장. 하나라도 잡지 못하면 이 시험을 믿을 수 없다
IDB="const idb=(k,v)=>new Promise"
BROKEN={
 '새 글을 지운다':[('app.js',IDB,"setTimeout(()=>idb('notes',[]),0);"+IDB)],
 '메모만 빠뜨린다':[('app.js',IDB,"for(const k of Object.keys(localStorage))if(k.startsWith('mark:'))localStorage.setItem(k,JSON.stringify(JSON.parse(localStorage.getItem(k)).map(({memo,...m})=>m)));"+IDB)],
 '문서 사본의 끝을 자른다':[('app.js',IDB,"setTimeout(async()=>{for(const d of await idb('docs')||[]){const v=await idb('d'+d.id);if(v)await idb('d'+d.id,v.map(x=>({...x,b:x.b.slice(0,-1,x.b.type)})))}},0);"+IDB)],
 '표시의 저장 이름을 바꾼다':[('app.js',"mkey='mark:'+k","mkey='marks:'+k")],
 '녹음 조각의 저장 이름을 바꾼다':[('rec.js',"'rec:'","'part:'")],
 '녹음 조각을 거꾸로 잇는다':[('rec.js',"get('rec:'+i)","get('rec:'+(m.n-1-i))")],
 '번역 대조의 저장소 이름을 바꾼다':[(f,"'moa-pair'","'moa-pair2'")for f in('pair.js','pairbox.js')],
}
async def main():
    E=editions();D=dict(E);a=sys.argv[1:];now=VER((R/'sw.js').read_text(encoding='utf-8'));fail=0
    prev=next(n for n,h in E if VER(git('show',h+':sw.js').decode())!=now) # 지금 코드와 다른 판 가운데 가장 새것
    async with async_playwright()as pw:
        if a==['--고장']:
            for n,e in BROKEN.items():
                _,bad=await once(pw,D[prev],e);print('○ 잡음'if bad else'✗ 놓침',n,'→',bad[0].split('\n')[0]if bad else'',flush=True);fail+=not bad
        else:
            for n in a or dict.fromkeys([prev,E[-1][0]]):
                if n not in D:sys.exit(f'{n}라는 판이 없습니다')
                k,bad=await once(pw,D[n]);print('✗'if bad else'○',f'{n} → 지금: 저장 항목 {k}개',flush=True);fail+=bool(bad)
                for x in bad:print('   ',x,flush=True)
    print(f'실패 {fail}개'if fail else'모두 통과');sys.exit(bool(fail))
if __name__=='__main__':asyncio.run(main())
