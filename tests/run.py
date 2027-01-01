"""브라우저로 앱을 실제로 열어 시험한다. 준비: pip install playwright && playwright install chromium
python3 tests/run.py            전부
python3 tests/run.py 낭독 옮기기   이름에 그 말이 든 것만
python3 tests/run.py --판 ask     build.py로 만든 판을 시험한다(ask, kit, test)
소리는 가짜 음성으로 시험한다. 실제 소리, 폰의 손동작, 실제 한글·워드에서 열리는지는 tests/점검표.md를 보고 사람이 확인한다"""
import asyncio,sys,os,re,json,pathlib,tempfile,threading,http.server,functools,traceback
from playwright.async_api import async_playwright
R=pathlib.Path(__file__).resolve().parent.parent;F=R/'tests/files';ED=sys.argv.pop(sys.argv.index('--판')+1)if'--판'in sys.argv else'';ROOT=R/'_build'/ED if ED else R;TMP=pathlib.Path(tempfile.mkdtemp());ALL=[]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_GET(self): # 앱을 다른 주소의 틀에 넣은 화면. 클로드 링크로 연 것을 흉내 낸다
        if self.path not in('/before','/framed'):return super().do_GET()
        b=(f'<style>iframe{{width:100%;height:90vh}}</style><iframe src="http://127.0.0.1:{SV.server_port}/index.html" sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups"></iframe>'if self.path=='/framed'else'<p>before').encode()
        self.send_response(200);self.send_header('content-type','text/html; charset=utf-8');self.end_headers();self.wfile.write(b)
SV=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT)));threading.Thread(target=SV.serve_forever,daemon=True).start();U=f'http://localhost:{SV.server_port}/'
def test(f):ALL.append(f);return f
def eq(a,b,m=''):assert a==b,f'{m} 기대 {b!r}, 실제 {a!r}'
# 가짜 음성: 읽으라고 한 글을 SAID에 적는다
KO="{name:'한국어',lang:'ko-KR',localService:true,default:true,voiceURI:'k'}";EN="{name:'English',lang:'en-US',localService:true,voiceURI:'e'}"
def voice(ms=5000,v=f'{KO},{EN}'):return"""(()=>{window.SAID=[];window.MS=%d;const V=[%s];let q=null,t;const s={speaking:false,pending:false,getVoices:()=>V,speak(u){if(!u.volume)return;clearTimeout(t);q=u;s.speaking=true;SAID.push([u.voice&&u.voice.voiceURI,u.text]);setTimeout(()=>u.onstart&&u.onstart(),5);t=setTimeout(()=>{s.speaking=false;if(q===u){q=null;u.onend&&u.onend()}},MS)},cancel(){clearTimeout(t);s.speaking=false;const u=q;q=null;u&&u.onerror&&u.onerror({error:'canceled'})},addEventListener(){}};Object.defineProperty(window,'speechSynthesis',{value:s,configurable:true});window.SpeechSynthesisUtterance=class{constructor(t){this.text=t;this.volume=1;this.rate=1}}})()"""%(ms,v)
class App:
    def __init__(s,b):s.b=b;s.ctx=[]
    async def new(s,loc='ko-KR',w=390,h=800,init=(),sw='block',net=False,pre=None,**k):
        c=await s.b.new_context(locale=loc,viewport={'width':w,'height':h},service_workers=sw,accept_downloads=True,**k);s.ctx.append(c);c.err=[]
        if not net:await c.route(lambda u:not u.startswith((U,'blob:','data:')),lambda r:r.abort())
        for i in init:await c.add_init_script(i)
        p=await c.new_page();p.on('pageerror',lambda e:c.err.append(str(e)))
        if pre:await pre(p)
        await p.goto(U);await p.wait_for_function('window.moaGuard&&window.moaPair');return p
    async def open(s,p,f):
        f=str(f if isinstance(f,pathlib.Path)else mk(*f));await p.set_input_files('#file',f);n=pathlib.Path(f).name;await p.wait_for_function("n=>moa.state().key&&moa.state().name===n",arg=n,timeout=20000);await p.wait_for_timeout(250)
    async def read(s,p):await p.click('#alb');await p.wait_for_function('SAID.length>0')
def mk(n,t):
    f=TMP/n;f.write_bytes(t if isinstance(t,bytes)else t.encode());return f
MD='# 돈오(頓悟)와 점수\n\n첫 문장이다. 둘째 문장이다. 셋째 문장이다.\n\n北冥有魚，其名爲鯤。不亦說乎？\n'

@test
async def 형식별로_열기(a):
    p=await a.new()
    for f,k in((F/'long.pdf','돈오점수'),(F/'a.hwpx','한글 시험'),(('t.md',MD),'둘째 문장'),(('t.html','<h1>가</h1><p>나다라 문단</p>'),'나다라'),(('t.csv','이름,값\n홍길동,3\n'.encode('cp949')),'홍길동')):
        await a.open(p,f);t=await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join(' '))");assert k in t,(str(f)[:40],t[:80])
@test
async def 워드_열기(a):
    import urllib.request
    try:urllib.request.urlopen(urllib.request.Request('https://cdn.jsdelivr.net/npm/docx-preview@0.3.5/dist/docx-preview.min.js',method='HEAD'),timeout=8)
    except Exception:return'건너뜀: 외부 부품을 받을 수 없는 곳'
    p=await a.new(net=True);await a.open(p,F/'a.docx');assert'사과와 배'in await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join(' '))")
def parts():
    t=(R/'parts.js').read_text(encoding='utf-8');return dict(re.findall(r"^'([^']+)':'([\w+/=]{44})'",t,re.M))
def online(u):
    import urllib.request
    try:return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'moakit-test'}),timeout=60).read()
    except Exception as e:
        if os.environ.get('GITHUB_ACTIONS'):raise AssertionError(f'GitHub에서는 부품을 받아 견주어야 한다: {u} {e!r}')  # 건너뛴 것이 통과로 보이지 않게
        return None
@test
async def 부품이_바뀌면_쓰지_않는다(a):
    # 가짜 부품: 지문과 다르면 거절하고, 지문을 가짜에 맞추면 실린다
    import hashlib,base64
    N='https://cdn.jsdelivr.net/npm/';D='docx-preview@0.3.5/dist/docx-preview.min.js';T='tesseract.js-core@5.1.0/tesseract-core-simd-lstm.wasm.js'
    fake={D:b"window.FAKE=1;window.docx={renderAsync:async(b,el)=>{const s=document.createElement('section');s.className='docx';s.textContent='fake';el.append(s)}}",T:b"self.TesseractCore=async()=>{throw Error('FAKE RAN')}"}
    src=(ROOT/'parts.js').read_text(encoding='utf-8')
    for good in(False,True):
        p=await a.new(net=True);t=src
        if good:
            for k,v in fake.items():t=t.replace(parts()[k],base64.b64encode(hashlib.sha256(v).digest()).decode())
        async def cdn(r):
            k=r.request.url[len(N):];await r.fulfill(body=fake.get(k,b''),content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'})
        await p.context.route(N+'**',cdn);await p.context.route('**/parts.js',lambda r:r.fulfill(body=t,content_type='text/javascript'));await p.reload();await p.wait_for_function('window.moaGuard')
        await p.set_input_files('#file',str(F/'a.docx'));await p.wait_for_timeout(1500);eq(await p.evaluate('window.FAKE||0'),int(good),'Word 부품')
        logs=[];p.on('console',lambda m:logs.append(m.text));m=await p.evaluate("(async()=>{const R=await import(new URL('pair-read.js',document.baseURI));const c=document.createElement('canvas');c.width=60;c.height=30;try{await R.ocr(c,'en');return'됨'}catch(e){return e.message}})()")
        assert any('FAKE RAN'in x for x in logs)==good,(good,logs);
        if not good:assert'확인해 둔 것과 달라'in m,m
@test
async def 진짜_부품의_지문(a):
    import hashlib,base64
    if online('https://cdn.jsdelivr.net/npm/utif@3.1.0/package.json')is None:return'건너뜀: 외부 부품을 받을 수 없는 곳'
    for k,h in parts().items():b=online('https://cdn.jsdelivr.net/npm/'+k);assert b and base64.b64encode(hashlib.sha256(b).digest()).decode()==h,k
    p=await a.new(net=True)
    r=await p.evaluate("""(async()=>{const o={};for(const u of partList().filter(u=>u.includes('@audio')&&!u.includes('/src/')))o[u.split('/')[5]]=typeof(await import(u)).decoder;
      const R=await import(new URL('pair-read.js',document.baseURI)),c=document.createElement('canvas');c.width=900;c.height=160;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,900,160);x.fillStyle='#000';x.font='64px sans-serif';x.fillText('Judgment 2026',40,100);o.ocr=(await R.ocr(c,'en')).text.trim();return o})()""");eq([v for k,v in r.items()if k!='ocr'],['function','function'],'소리 부품');assert'Judgment'in r['ocr'],r
@test
async def 보관해_둔_부품도_견준다(a):
    if ED:return'건너뜀: 설치형에만 있다'
    import hashlib,base64
    p=await a.new(sw='allow',net=True);u='https://cdn.jsdelivr.net/npm/utif@3.1.0/UTIF.js';await p.wait_for_function('navigator.serviceWorker.controller',timeout=60000)
    await p.evaluate("u=>caches.open('later').then(c=>c.put(u,new Response('window.HACK=1',{headers:{'Content-Type':'text/javascript'}})))",u)
    r=await p.evaluate("u=>fetch(u).then(r=>r.text()).catch(()=>'막음')",u);assert'HACK'not in r,'상한 사본을 내주었다';eq(await p.evaluate("u=>caches.open('later').then(c=>c.match(u)).then(r=>r?r.text():'').then(t=>t.includes('HACK'))",u),False,'상한 사본이 남았다')
@test
async def 새_판이면_고친_자료를_받는다(a):
    if ED:return'건너뜀: 설치형에만 있다'
    import hashlib,base64
    p=await a.new(sw='allow');await p.wait_for_function('navigator.serviceWorker.controller',timeout=60000);u=await p.evaluate("new URL('lib/hanzi.json',document.baseURI).href");good=(ROOT/'lib/hanzi.json').read_text(encoding='utf-8')
    get="u=>fetch(u).then(r=>r.text())";keep="u=>caches.open('later').then(c=>c.match(u)).then(r=>r?r.text():null)";old="([u,s])=>caches.open('later').then(c=>c.put(u,new Response('옛것',{headers:s?{'X-Sum':s}:{}})))"
    for s in('','old'):  # 지문을 적기 전 앱이 남긴 것, 앞의 판이 남긴 것
        await p.evaluate(old,[u,s]);assert await p.evaluate(get,u)==good,'옛 자료를 내주었다';await p.wait_for_timeout(200);assert await p.evaluate(keep,u)==good,'옛 자료가 남았다'
    await p.context.set_offline(True);assert await p.evaluate(get,u)==good,'인터넷 없이'
    await p.evaluate(old,[u,'old']);eq(await p.evaluate(get,u),'옛것','받을 수 없으면 있던 것이라도')
    eq(p.context.err,[])
@test
async def 깨진_파일은_안내한다(a):
    p=await a.new()
    for n,b in(('e.pdf',b''),('f.pdf',b'%PDF-1.7\nx'),('c.pdf',(F/'long.pdf').read_bytes()[:3000]),('f.docx',b'PK\x03\x04zz'),('f.hwp',bytes([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1])+b'0'*600),('e.md',b''),('f.epub',b'zz')):
        await p.set_input_files('#file',str(mk(n,b)));await p.wait_for_timeout(900);eq(await p.evaluate('moa.state().key'),'',n);t=await p.inner_text('body');assert re.search('열지 못|열 수 없|빈 문서|손상',t),n
    await a.open(p,('ok.md',MD));eq(p.context.err,[])
@test
async def 문서의_꾸밈이_앱의_꾸밈과_섞이지_않는다(a):
    # 문서가 앱과 같은 클래스 이름을 쓰면 앱의 꾸밈이 붙어 글이 포개졌다(tx, row, ch ...). 앱의 모든 클래스 이름과 태그 꾸밈으로 견준다
    css=' '.join(re.findall(r'<style[^>]*>(.*?)</style>',(ROOT/'index.html').read_text(encoding='utf-8'),re.S));C=sorted(set(re.findall(r'\.([a-zA-Z][\w-]*)',re.sub(r'url\([^)]*\)|"[^"]*"','',css))));assert len(C)>60 and{'tx','row','ch'}<=set(C),C
    own='.tx{color:rgb(1,2,3)}.tx.row>b{color:rgb(4,5,6)}[class^="ch"]{color:rgb(7,8,9)}[class~="s"]{color:rgb(10,11,12)}[class="card big"]{color:rgb(13,14,15)}.md\\:w-1\\.5{color:rgb(16,17,18)}[title=".tx"]{color:rgb(19,20,21)}@media all{.sl{color:rgb(22,23,24)}}body.page .fig{color:rgb(25,26,27)}'
    T='<h1>제목 <small>작게</small></h1><main><dl><dt>낱말</dt><dd>풀이</dd></dl></main>'
    H='<!DOCTYPE html><html><head><style>body{font:16px/1.6 serif}'+'%s</style></head><body class="page"><p id="base">기준</p>'+''.join(f'<p class="{c}" title="c-{c}">글 {c}</p>'for c in C)+T+'%s</body></html>'
    O='<p class="tx row" title="o1">가<b title="o2">나</b></p><p class="chap" title="o3">다</p><p class="a s" title="o4">라</p><p class="card big" title="o5">마</p><p class="md:w-1.5" title="o6">바</p><p title=".tx">사</p><p class="sl" title="o8">아</p><p class="fig" title="o9">자</p>'
    KEY="['position','display','color','backgroundColor','fontSize','fontFamily','fontWeight','letterSpacing','textAlign','whiteSpace','margin','padding','borderTopWidth','overflowX','flexGrow','maxWidth','boxShadow','touchAction']"
    p=await a.new()
    await a.open(p,('겹침.html',H%('','')))
    bad=await p.evaluate("K=>{const L=[...document.querySelectorAll('#pages [title^=c-]')],g=e=>{const c=getComputedStyle(e);return K.map(k=>c[k]).join('|')},b=g(document.querySelector('#pages [data-id=base]'));return[L.length,L.filter(e=>g(e)!==b).map(e=>e.title.slice(2))]}".replace('K=>{','()=>{const K='+KEY+';'))
    eq(bad,[len(C),[]],'앱의 꾸밈이 붙은 클래스')
    # 태그: 꾸밈이 없는 브라우저 그대로의 모양과 견준다
    q="sel=>{const K="+KEY+",D=document,r=D.querySelector(sel);return['h1','h1 small','main','dl','dt','dd'].map(t=>{const c=getComputedStyle(r.querySelector(t));return t+': '+K.map(k=>c[k]).join('|')})}"
    got=await p.evaluate(q,'#pages .ep');f=await p.context.new_page();await f.set_content('<!DOCTYPE html><style>body{font:16px/1.6 serif}div{overflow-wrap:anywhere;color:'+await p.evaluate("getComputedStyle(document.querySelector('#pages .ep')).color")+'}</style><div id="z">'+T+'</div>');eq(got,await f.evaluate(q,'#z'),'앱의 꾸밈이 붙은 태그')
    # 읽기 화면: 클래스를 걷어 내므로 태그만 본다
    await p.click('#read');await p.wait_for_selector('#text dd');eq(await p.evaluate("(()=>{const c=(t,k)=>getComputedStyle(document.querySelector('#text '+t))[k];return[c('dl','display'),c('dt','borderTopWidth'),c('dd','textAlign'),c('main','overflowX'),c('main','position'),c('h1 small','display')]})()"),['block','0px','start','visible','static','inline'],'읽기 화면')
    # 문서가 제 클래스에 준 꾸밈은 그대로 먹는다
    await a.open(p,('제꾸밈.html',H%(own,O)));await p.click('#page');eq(await p.evaluate("['o1','o2','o3','o4','o5','o6','.tx','o8','o9'].map(t=>getComputedStyle(document.querySelector(`#pages [title=\"${t}\"]`)).color)"),[f'rgb({i}, {i+1}, {i+2})'for i in range(1,26,3)],'문서의 꾸밈');eq(p.context.err,[])
@test
async def 문서에_심은_코드는_돌지_않는다(a):
    p=await a.new();X='<img src=x onerror="window.HACK=1"><script>window.HACK=2</script><a href="javascript:window.HACK=3">링크</a><iframe srcdoc="<script>parent.HACK=4</script>"></iframe><svg onload="window.HACK=5"></svg><p>글</p>'
    for f in(('x.html','<h1>가</h1>'+X),('x.md','# 가\n'+X+'\n\n[눌러](javascript:window.HACK=6)\n')):
        await a.open(p,f);await p.wait_for_timeout(600);eq(await p.evaluate("[window.HACK||0,document.querySelectorAll('a[href^=javascript]').length]"),[0,0],f[0])
@test
async def 되풀이해_열어도_메모리가_쌓이지_않는다(a):
    p=await a.new();c=await p.context.new_cdp_session(p);L=[]
    for i in range(10):
        await a.open(p,F/'long.pdf');await p.click('#home');await p.wait_for_timeout(80)
        if i in(3,9):await c.send('HeapProfiler.collectGarbage');L.append((await c.send('Memory.getDOMCounters'))['nodes'])
    assert L[1]<L[0]*1.15,L
@test
async def 빨리_바꾸어도_꼬이지_않는다(a):
    p=await a.new()
    for f in(F/'long.pdf',mk('a.md','가나다'),F/'long.pdf',mk('last.md','마지막 글')):await p.set_input_files('#file',str(f));await p.wait_for_timeout(30)
    await p.wait_for_timeout(2000);eq(await p.evaluate("[moa.state().name,document.getElementById('name').textContent]"),['last.md']*2);eq(p.context.err,[])
@test
async def 화면이_넘치지_않고_단추에_이름이_있다(a):
    for l in('ko-KR','en-US'):
        for w in(360,1300):
            p=await a.new(l,w)
            for s in(0,1):
                if s:await a.open(p,F/'long.pdf')
                eq(await p.evaluate('document.documentElement.scrollWidth>innerWidth'),False,f'{l} {w}');eq(await p.evaluate("[...document.querySelectorAll('button,select,input,textarea')].filter(x=>x.offsetParent&&!(x.textContent.trim()||x.ariaLabel||x.title||x.labels?.length||x.placeholder||x.getAttribute('aria-labelledby'))).map(x=>x.id)"),[],'이름 없는 단추')
            if l=='en-US':
                t=await p.evaluate("[...document.querySelectorAll('button,label,h1,h2')].filter(x=>x.offsetParent&&x.id!=='langb').map(x=>x.textContent).filter(x=>/[가-힣]/.test(x))");eq(t,[],'영어 화면에 남은 한국어')
            await p.context.close()
@test
async def 첫_화면과_뒤로_가기(a):
    p=await a.new(init=[voice()]);await a.open(p,F/'long.pdf');await p.click('#home');assert await p.is_visible('#empty')
    await a.open(p,F/'long.pdf');await a.read(p);await p.go_back();await p.wait_for_timeout(400);eq(await p.evaluate("[document.getElementById('aldlg').open,!!moa.state().key]"),[False,True],'뒤로 한 번');await p.go_back();await p.wait_for_timeout(400);assert await p.is_visible('#empty')
    await a.open(p,F/'long.pdf');await a.read(p);await p.locator('#alhd button').first.click();await p.wait_for_timeout(300);assert await p.is_visible('#empty')
@test
async def 낭독_읽는_말(a):
    p=await a.new(init=[voice(25)]);await a.open(p,('r.md',MD));await a.read(p);await p.wait_for_function('!moaAloud.on');eq(await p.evaluate('SAID.map(x=>x[1])'),['돈오와 점수','첫 문장이다.','둘째 문장이다.','셋째 문장이다.','북명유어, 기명위곤.','불역열호?'])
    p=await a.new(init=[voice(25)]);await a.open(p,('e.md','23\n\nThis is a long English sentence about judgment in Lisp.1 Looking back, he agreed with it.\n\n1.2\n'));await a.read(p);await p.wait_for_function('!moaAloud.on');eq(await p.evaluate('[...new Set(SAID.map(x=>x[0]))]'),['e'],'쪽 번호도 책의 말로');eq((await p.evaluate('SAID.map(x=>x[1])'))[1:3],['This is a long English sentence about judgment in Lisp.','Looking back, he agreed with it.'])
@test
async def 낭독_두드리기와_구간(a):
    p=await a.new(init=[voice()]);await a.open(p,('r.md',MD));await a.read(p);await p.click('#almsg button');b=await p.locator('#altx').bounding_box();X,Y=b['x']+80,b['y']+b['height']*.7;cur=lambda:p.evaluate("+document.querySelector('#altx .on').dataset.i");on=lambda:p.evaluate('moaAloud.on')
    await p.mouse.click(X,Y);await p.wait_for_timeout(450);eq(await on(),False,'한 번');await p.mouse.click(X,Y);await p.wait_for_timeout(600);eq(await on(),True,'다시')
    await p.mouse.dblclick(X,Y);await p.wait_for_timeout(400);eq(await cur(),1,'두 번');await p.mouse.move(X,Y);await p.mouse.down();await p.wait_for_timeout(700);await p.mouse.up();await p.wait_for_timeout(300);eq(await cur(),0,'길게')
    await p.locator('#alct button').nth(4).click();await p.click('#altx [data-i="1"]');await p.locator('#almsg button').nth(1).click();await p.evaluate('SAID.length=0;MS=30');await p.click('#altx [data-i="2"]');await p.wait_for_function('SAID.length>1&&!moaAloud.on');eq(await p.evaluate('SAID.map(x=>x[1])'),['첫 문장이다.','둘째 문장이다.'],'구간')
@test
async def 낭독_설정이_글을_가리지_않는다(a):
    for w,h in((390,600),(360,560),(844,330),(1500,560)):
        p=await a.new(w=w,h=h,init=[voice()]);await a.open(p,('r.md',MD));await a.read(p);await p.click('#alsb');await p.wait_for_timeout(200);r=await p.evaluate("(()=>{const r=i=>document.getElementById(i).getBoundingClientRect();return[r('altx').height,r('alset').top-r('altx').bottom,r('alct').bottom-innerHeight,r('alct').top-r('alset').bottom]})()");assert r[0]>=85 and abs(r[1])<2 and r[2]<=1 and r[3]>-1,(w,h,r)
@test
async def 낭독_위험한_목소리(a):
    WIN='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36';V="{name:'Microsoft Heami - Korean (Korean)',lang:'ko-KR',localService:true,default:true,voiceURI:'h'},{name:'Google 한국의',lang:'ko-KR',localService:false,voiceURI:'g'}"
    p=await a.new(init=[voice(v=V)],user_agent=WIN);await a.open(p,('r.md',MD));await p.click('#alb');await p.wait_for_timeout(700);eq(await p.evaluate('SAID.length'),0,'묻기 전에 부르지 않는다');await p.get_by_text('인터넷 음성 쓰기').click();await p.wait_for_function('SAID.length>0');eq(await p.evaluate('SAID[0][0]'),'g')
    WV='Mozilla/5.0 (Linux; Android 14; SM-S928N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36'
    p=await a.new(init=[voice()],user_agent=WV);await a.open(p,('r.md',MD));eq(await p.evaluate('SAID.length'),0,'앱 속 화면')
    if ED in('ask','test'):await p.click('#alb');await p.wait_for_selector('#alno[open]',timeout=15000);eq(await p.evaluate('SAID.length'),0)
    else:eq(await p.locator('#alb').count(),0,'앱 속 화면에는 단추가 없다')
@test
async def 낭독이_끊기면_잇는다(a):
    p=await a.new(init=[voice()]);await a.open(p,F/'long.pdf');await a.read(p);await p.locator('#alct button').nth(5).click();await p.wait_for_timeout(700);await p.reload();await p.wait_for_selector('#alcut');await p.locator('#alcut button').first.click();await p.wait_for_selector('#aldlg[open] .on',timeout=20000);assert'2쪽'in await p.inner_text('#alhd')
    try:await p.goto('chrome://crash',timeout=3000)
    except Exception:pass
    q=await p.context.new_page();await q.goto(U);await q.wait_for_selector('#alcut');assert'갑자기 꺼졌습니다'in await q.inner_text('#alcut')
async def pair(a,p,e='The cat sat.\n\nIt rained all day.\n\nWe went home late.\n',k='고양이가 앉았다.\n\n온종일 비가 왔다.\n\n우리는 늦게 집에 갔다.\n'):
    await p.click('#pairb');fr=None
    for _ in range(100):
        fr=next((f for f in p.frames if'pair.html'in f.url),None)
        if fr and await fr.evaluate('!!window.pairApi'):break
        await p.wait_for_timeout(100)
    await fr.set_input_files('#fsrc',str(mk('src.md',e)));await fr.set_input_files('#ftr',str(mk('tr.md',k)));await fr.click('#start');await fr.wait_for_selector('.row',timeout=20000);return fr
@test
async def 번역_대조(a):
    for l in('ko-KR','en-US'):
        p=await a.new(l,init=[voice()]);fr=await pair(a,p);n=await fr.locator('.row').count();eq(n,3,'짝');await p.wait_for_timeout(600);await fr.click('#loud');await p.wait_for_function('SAID.length>0');eq(await p.evaluate('SAID[0][1]'),'고양이가 앉았다.');await p.locator('#alhd button').nth(1).click();await p.wait_for_timeout(200)
        await fr.click('#top0');await p.wait_for_timeout(400);assert await p.is_visible('#empty');eq(await p.evaluate('moaPair.count()'),1,'하던 작업');eq(p.context.err,[])
@test
async def 자료_옮기기(a):
    p=await a.new();await a.open(p,('keep.md',MD));await p.click('#dkeep');await p.wait_for_function("moaShelf.docs.length===1");await p.evaluate("localStorage.setItem('mark:시험',JSON.stringify([{n:1,q:'돈오',memo:'메모'}]))");await p.click('#home');await pair(a,p);await p.evaluate('moaPair.home()')
    await p.click('#move');await p.click('#vout');await p.wait_for_selector('#fdlg[open]')
    async with p.expect_download()as d:await p.click('#fdown')
    f=TMP/'data.zip';await(await d.value).save_as(f);assert await p.evaluate("+localStorage.getItem('bkt')>0"),'내보낸 때'
    q=await a.new();await q.click('#move');await q.set_input_files('#vfile',str(f));await q.wait_for_function("moaShelf.docs.length===1",timeout=15000);await q.wait_for_function("document.getElementById('vmsg').textContent.includes('가져왔습니다')");eq(await q.evaluate("moaPair.count()"),1,'번역 대조');eq(await q.evaluate("JSON.parse(localStorage.getItem('mark:시험'))[0].memo"),'메모')
    b=f.read_bytes();i=len(b)//3;await q.set_input_files('#vfile',str(mk('bad.zip',b[:i]+bytes([b[i]^255])+b[i+1:])));await q.wait_for_timeout(1200);assert not q.context.err
@test
async def 주소가_바뀐_것을_알린다(a):
    # 옛 주소의 앱은 새 판을 받지 못하고 자료도 저절로 넘어가지 않는다. 한 줄은 늘 보이고 누르면 방법이 나온다
    for l,W in(('ko-KR',('moareads.com','모아리즈','저절로 옮겨지지 않습니다','내보내기','가져오기','지우지 마십시오')),('en-US',('moareads.com','does not move by itself','Export','Import','Do not remove'))):
        p=await a.new(l)
        if ED:await p.wait_for_timeout(1500);eq(await p.locator('#mvd').count(),0,'클로드에서 여는 판에는 없다');continue
        await p.wait_for_selector('#mvt');assert('옛 주소'if l[0]=='k'else'old address')in await p.inner_text('#stage'),'새 앱과 가릴 표시';assert'moareads.com'in await p.inner_text('#mvt');eq(await p.locator('#mvd .mvb').is_visible(),False,'처음에는 한 줄만');await p.click('#mvt');t=await p.inner_text('#mvd')
        for w in W:assert w in t,f'"{w}"이 없다: {t}'
        eq(await p.get_attribute('#mvd a','href'),'https://moareads.com/');eq(await p.evaluate('document.documentElement.scrollWidth<=innerWidth'),True,'가로로 넘친다')
        await p.click('#mvout');assert await p.locator('#vdlg').evaluate('d=>d.open'),'자료 옮기기 창';await p.click('#vx')
        await p.click('#mvt');eq(await p.locator('#mvd .mvb').is_visible(),False,'접기');eq(p.context.err,[])
@test
async def 내보내기에_담기지_않는_것을_알린다(a):
    # 텍스트 찍기, 마치지 못한 녹음, 문답은 자료 옮기기 파일에 들어가지 않는다. 주소나 기기를 옮기기 전에 알아야 잃지 않는다
    PUT="()=>new Promise(k=>{const r=indexedDB.open('viewer');r.onsuccess=()=>{const t=r.result.transaction('kv','readwrite'),s=t.objectStore('kv');s.put({L:[{id:'a',b:new Blob(['x']),t:'글'},{id:'b',b:new Blob(['y']),t:''}]},'shot');s.put({n:1,len:16000,title:'회의',at:1,rate:16000},'rec');localStorage.setItem('ask:x','[{\"q\":\"a\",\"a\":\"b\"}]');t.oncomplete=()=>{r.result.close();k()}}})"
    for l,W in(('ko-KR',('담기지 않는 것','텍스트 찍기 2장','마치지 못한 녹음 1개','문답이 있는 문서 1개')),('en-US',('Not included','2 captured pages','1 unfinished recording','Q&A for 1 document'))):
        p=await a.new(l);await p.click('#move');await p.wait_for_function("document.getElementById('gst').textContent.length>10");eq(await p.locator('#gleft').is_visible(),False,'없을 때는 보이지 않는다');await p.click('#vx')
        await p.evaluate(PUT);await p.click('#move');await p.wait_for_selector('#gleft',state='visible',timeout=5000);t=await p.inner_text('#gleft')
        for w in W:assert w in t,f'"{w}"이 없다: {t}'
        eq(p.context.err,[])
@test
async def 가져온_번역_대조가_덮어쓰지_않는다(a):
    # 같은 작업을 두 기기에서 고친 뒤 가져오면 둘 다 남는다. 이름에 붙임표가 든 작업도 빠뜨리지 않는다
    for l,tag in(('ko-KR','(가져온 것)'),('en-US','(imported)')):
        p=await a.new(l);await pair(a,p);await p.evaluate('moaPair.home()')
        r=await p.evaluate("""async()=>{const d=async()=>(await moaPair.dump()).list.map(x=>x.p),[a]=await d(),L=async p=>{const r=await moaPair.load([{p:structuredClone(p)}],{});return[r.n,r.same]},k=a.ord[0],
          b=structuredClone(a);b.at=a.at+1000;b.S[k].t='다른 기기에서 고친 글';const o=[await L(a),await L(b),await L(b),await L({...b,at:a.at-1000}),await L({...a,id:'cl-x'})],W=await d();return[o,W.length,W.find(p=>p.id===a.id).S[k].t===a.S[k].t,W.filter(p=>p.S[k].t==='다른 기기에서 고친 글').map(p=>p.name.slice(a.name.length+1))]}""")
        eq(r,[[[0,1],[1,0],[0,1],[0,1],[1,0]],3,True,[tag]]);eq(p.context.err,[])
@test
async def 저장_자료_지키기(a):
    ST="window.ASK=0;Object.defineProperty(navigator.storage,'persisted',{value:async()=>!!window.OKP});Object.defineProperty(navigator.storage,'persist',{value:async()=>{ASK++;return window.OKP=true}});"
    p=await a.new(init=[ST]);await p.wait_for_timeout(1800);eq(await p.evaluate('ASK'),0,'자료가 없으면 요청하지 않는다');eq(await p.locator('#gnote').count(),0)
    D="if(!localStorage.getItem('bk0')){localStorage.setItem('mark:시험','[{\"n\":1}]');localStorage.setItem('bk0',Date.now()-40*864e5)}"
    for l,w in(('ko-KR','한 달 뒤에 알림'),('en-US','Remind me in a month')):
        p=await a.new(l,init=[ST,D]);await p.wait_for_selector('#gnote');eq(await p.evaluate('ASK'),1,'요청');await p.locator('#gnote button').first.click();await p.wait_for_function("document.getElementById('gst').textContent.length>10");assert('켜짐'if l[0]=='k'else'on.')in await p.inner_text('#gst');await p.click('#vx');await p.get_by_text(w).click();eq(await p.locator('#gnote').count(),0);await p.reload();await p.wait_for_timeout(2200);eq(await p.locator('#gnote').count(),0,'미루면 다시 묻지 않는다')
    p=await a.new(init=[ST,D],user_agent='Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0');await p.wait_for_selector('#gnote');eq(await p.evaluate('ASK'),0,'파이어폭스는 눌렀을 때만')
@test
async def 인터넷_없이_열기(a):
    if ED:return'건너뜀: 설치형에만 있다'
    p=await a.new(sw='allow');await p.wait_for_function('navigator.serviceWorker.controller',timeout=60000);await p.context.unroute_all();await p.context.set_offline(True);await p.reload();await p.wait_for_function('window.moaGuard',timeout=20000);await a.open(p,F/'long.pdf');await p.click('#home');await pair(a,p)
@test
async def 판마다_다른_기능(a):
    want={'':'install move','kit':'newer move','ask':'askb move','test':'clsb move'}[ED].split();none={'':'newer askb clsb','kit':'askb clsb install','ask':'clsb newer install','test':'askb newer install'}[ED].split()
    for l in('ko-KR','en-US'):
        p=await a.new(l);eq([i for i in want if not await p.locator('#'+i).count()],[],'있어야 할 것');eq([i for i in none if await p.locator('#'+i).count()],[],'없어야 할 것');eq(await p.evaluate("[!!window.MOA_AI,!!window.MOA_CLASSIC]"),[ED in('ask','test'),ED=='test'])
        if ED=='ask':await a.open(p,('q.md',MD));await p.click('#askb');await p.wait_for_timeout(400);assert await p.evaluate("[...document.querySelectorAll('button')].some(x=>x.offsetParent&&/질문 복사|Copy question|Copy/.test(x.textContent))"),'질문 복사'
        if ED=='test':
            await p.click('#clsb')
            for _ in range(80):
                f=next((x for x in p.frames if'pair.html'in x.url),None)
                if f and await f.locator('.cw').count():break
                await p.wait_for_timeout(100)
            eq(await f.locator('.cw').count()>1,True,'고전')
        eq(p.context.err,[])
# ---- 편집 초안, 새 글, 소리와 자막, 인쇄: 2026-12-27 외부 점검에서 나온 하자 아홉 가지
DB="k=>new Promise(o=>{const r=indexedDB.open('viewer');r.onsuccess=()=>{const q=r.result.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>{r.result.close();o(q.result??null)}}})"
FULL="()=>{navigator.storage.estimate=async()=>({quota:10,usage:10})}"
async def inner(a,**k):  # 앱 안쪽의 값을 볼 수 있게 IN('식')을 붙여 연다
    async def add(r):await r.fulfill(body=(ROOT/'app.js').read_text(encoding='utf-8')+'\n;window.IN=s=>eval(s);',content_type='text/javascript')
    p=await a.new(pre=lambda p:p.route(re.compile(r'/app\.js'),add),**k)
    async def IN(s,arg=None):return await p.evaluate("([s,a])=>{window.ARG=a;return IN(s)}",[s,arg])
    return p,IN
def twin(n,w):
    import zipfile,io
    b=io.BytesIO()
    with zipfile.ZipFile(F/'a.hwpx')as z,zipfile.ZipFile(b,'w')as o:
        for i in z.infolist():
            d=z.read(i)
            if i.filename.endswith('section0.xml'):d=d.replace('한글 시험'.encode(),w.encode())
            o.writestr(i,d)
    return n,b.getvalue()
def wav(sec,mid=0,hz=8000):
    import struct,math
    n=sec*hz;b=bytearray(b''.join(struct.pack('<h',int(3000*math.sin(i/9)))for i in range(n)))
    if mid:b[len(b)//2:len(b)//2+4000]=bytes(4000)
    return b'RIFF'+struct.pack('<I',36+len(b))+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,hz,hz*2,2,16)+b'data'+struct.pack('<I',len(b))+bytes(b)
def srt(*l):return''.join(f'{i}\n00:00:{a:02d},000 --> 00:00:{b:02d},000\n{t}\n\n'for i,(a,b,t)in enumerate(l,1))
async def fix(p,w):
    await p.click('#edit');await p.wait_for_selector('#elist>p');await p.locator('#elist>p').first.click();await p.locator('#elist textarea').fill(w)
@test
async def 문서마다_초안이_따로_남는다(a):
    p=await a.new();A,B=twin('가.hwpx','가 문서'),twin('나.hwpx','나 문서')
    await a.open(p,A);await fix(p,'가를 고침');await p.click('#eclose');await a.open(p,B);await fix(p,'나를 고침');await p.click('#eclose')
    for f,w in((A,'가를 고침'),(B,'나를 고침')):
        await a.open(p,f);await p.click('#edit');await p.wait_for_selector('#elist>p');assert await p.locator('#edr').is_visible(),f[0]+': 이어서 할 초안이 없다';await p.click('#edry');await p.wait_for_timeout(500);assert w in await p.inner_text('#elist'),(f[0],(await p.inner_text('#elist'))[:200]);await p.click('#eclose')
@test
async def 보관에_실패하면_초안을_지우지_않는다(a):
    p=await a.new();A=twin('가.hwpx','가 문서');await a.open(p,A);await fix(p,'가를 고침');await p.locator('#elist>p').first.click();await p.click('#esave');await p.wait_for_selector('#fdlg[open]');await p.evaluate(FULL);await p.click('#fkeep');await p.wait_for_timeout(2500)
    eq(await p.evaluate(DB,'docs')or[],[],'보관은 실패해야 하는 시험');await p.reload();await p.wait_for_function('window.moaGuard');await a.open(p,A);await p.click('#edit');await p.wait_for_selector('#elist>p');await p.wait_for_timeout(300);assert await p.locator('#edr').is_visible(),'초안이 사라졌다'
@test
async def 보관에_성공하면_초안을_치운다(a):
    p=await a.new();A,B=twin('가.hwpx','가 문서'),twin('나.hwpx','나 문서');await a.open(p,B);await fix(p,'나를 고침');await p.click('#eclose')
    await a.open(p,A);await fix(p,'가를 고침');await p.locator('#elist>p').first.click();await p.click('#esave');await p.wait_for_selector('#fdlg[open]');await p.click('#fkeep');await p.wait_for_function("moaShelf.docs.length===1");await p.wait_for_timeout(600)
    await a.open(p,A);await p.click('#edit');await p.wait_for_selector('#elist>p');assert not await p.locator('#edr').is_visible(),'치우지 않았다';await p.click('#eclose')
    await a.open(p,B);await p.click('#edit');await p.wait_for_selector('#elist>p');assert await p.locator('#edr').is_visible(),'다른 문서의 초안까지 지웠다'
@test
async def 초안을_옮기고_앞_버전의_초안도_잇는다(a):
    p,IN=await inner(a);w="{id:ARG,name:ARG,n:2,m:{a:ARG}}"
    await IN("idb('draft',%s)"%w,'옛문서');await IN("putDraft(ARG,%s)"%w,'새문서');eq(await IN("getDraft(ARG).then(x=>x?.m.a)",'옛문서'),'옛문서','앞 버전이 남긴 초안');eq(await IN("allDrafts().then(l=>l.length)"),2)
    eq(await IN("idb('draft').then(x=>x.id)"),'새문서','앞 버전이 읽는 자리')
    await p.click('#move');await p.wait_for_function("document.getElementById('vsum').textContent.includes('수정 4곳')");await p.click('#vout');await p.wait_for_selector('#fdlg[open]')
    async with p.expect_download()as d:await p.click('#fdown')
    z=TMP/'옮김.zip';await(await d.value).save_as(z);q,IN2=await inner(a);await q.click('#move');await q.set_input_files('#vfile',str(z));await q.wait_for_function("document.getElementById('vmsg').textContent.includes('가져왔습니다')",timeout=15000);eq(await IN2("allDrafts().then(l=>l.map(x=>x.id).sort())"),['새문서','옛문서'])
    await IN("putDraft(ARG,null)",'새문서');eq(await IN("allDrafts().then(l=>l.map(x=>x.id))"),['옛문서'])
@test
async def 남기지_못하면_알리고_닫지_않는다(a):
    p=await a.new();await a.open(p,twin('가.hwpx','가 문서'));await fix(p,'가를 고침');await p.evaluate("()=>{window.PUT=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){const r=PUT.apply(this,a);this.transaction.abort();return r}}")
    await p.click('#eclose');await p.wait_for_timeout(400);assert await p.locator('#ed').is_visible(),'알리지 않고 닫았다';assert'남기지 못했습니다'in await p.inner_text('#est');await p.click('#eclose');await p.wait_for_timeout(300);assert not await p.locator('#ed').is_visible(),'두 번 눌러도 닫히지 않는다'
@test
async def 가운데만_다른_소리는_다른_파일이다(a):
    p=await a.new();K=[]
    for m in(0,1):await a.open(p,('같은이름.wav',wav(150,m)));K.append(await p.evaluate('moa.state().key'))
    assert K[0]!=K[1],K
    for m,k in((0,K[0]),(1,K[1])):await a.open(p,('같은이름.wav',wav(150,m)));eq(await p.evaluate('moa.state().key'),k,'다시 열면 같은 파일')
    import hashlib;b=wav(150);h='같은이름.wav|%d|'%len(b);eq(K[0],hashlib.sha256(h.encode()+b[:1<<20]+b[-(1<<16):]).hexdigest()[:32],'먼저 남긴 표시가 이어지는 이름표')
@test
async def 새_글_저장에_실패하면_다시_저장한다(a):
    p=await a.new();await p.click('#newnote');await p.fill('#enote','처음');await p.wait_for_timeout(1200)
    await p.evaluate("()=>{window.PUT=IDBObjectStore.prototype.put;window.BACK=()=>{IDBObjectStore.prototype.put=PUT};IDBObjectStore.prototype.put=function(...a){const r=PUT.apply(this,a);this.transaction.abort();return r}}");await p.fill('#enote','처음 그리고 나중');await p.wait_for_timeout(1300);await p.evaluate('BACK()')
    await p.click('#eclose');await p.wait_for_timeout(500);eq((await p.evaluate(DB,'notes'))[0]['text'],'처음 그리고 나중')
def film():
    import subprocess
    f=TMP/'v.webm'
    if not f.exists():subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc=s=160x120:r=10:d=12','-c:v','libvpx','-y',str(f)],check=True)
    return f
SHOWN="[...D.media.textTracks].filter(t=>t.mode==='showing').flatMap(t=>[...t.cues].map(c=>c.text))"
@test
async def 지운_자막은_화면에서도_사라진다(a):
    import shutil
    if not shutil.which('ffmpeg'):return'건너뜀: ffmpeg가 없다'
    p,IN=await inner(a,w=900);await a.open(p,film())
    put="(async t=>{T={name:'v',dur:12,t:12,cues:[{s:0,e:5,t},{s:5,e:11,t:t+'2'}],lang:'ko',model:'x',done:true,at:1};await idb('asr:'+D.key,T);videoText()})(ARG)"
    await IN(put,'옛');eq(await IN(SHOWN),['옛','옛2']);await p.evaluate("document.getElementById('tbtn').click()");await p.wait_for_selector('#tdlg[open]');await p.evaluate("document.getElementById('tdel').click(),document.getElementById('tdel').click()");await p.wait_for_timeout(400);eq(await IN(SHOWN),[],'지운 뒤')
    await IN(put,'새');eq(await IN(SHOWN),['새','새2'],'개수가 같은 새 글')
    # 자료 옮기기에서 "가져온 글로 바꾸기"를 눌렀을 때: 줄 수가 같아도 바뀐 자막이 나온다
    await IN("(async()=>{const r=await idb('asr:'+D.key);swap=[[D.key,{...r,cues:r.cues.map(c=>({...c,t:'옮긴 '+c.t}))}]]})()");await p.evaluate("document.getElementById('vswap').click()");await p.wait_for_timeout(600);eq(await IN(SHOWN),['옮긴 새','옮긴 새2'],'가져온 글')
@test
async def 다음_곡이_깨져도_지금_곡은_남는다(a):
    p,IN=await inner(a,w=900);await p.set_input_files('#file',[str(mk('1.wav',wav(5))),str(mk('2.mp3',b'ID3'+b'x'*9000))]);await p.wait_for_function("moa.state().key&&moa.state().name.startsWith('1.wav')");await p.wait_for_timeout(400)
    await p.evaluate("document.getElementById('anext').click()");await p.wait_for_timeout(4000);eq(await IN("[moa.state().name.slice(0,5),!!D.media.getAttribute('src')]"),['1.wav',True])
    await IN("D.media.play().then(()=>1)");await p.wait_for_function("IN('D.media.currentTime>0')",timeout=5000)
@test
async def 구간_반복이_문장_반복을_끈다(a):
    p,IN=await inner(a,w=900);await a.open(p,('말.wav',wav(30)));await IN("addText(new File([ARG],'말.srt'))",srt((1,10,'하나'),(10,12,'둘'),(12,25,'셋')));await p.wait_for_selector('#trep:visible')
    at="D.media.pause(),D.media.currentTime=ARG,new Promise(k=>setTimeout(k,250))"
    await IN(at,10.5);await p.evaluate("document.getElementById('trep').click()");await IN(at,10);await p.evaluate("document.getElementById('abtn').click()");await IN(at,20);await p.evaluate("document.getElementById('abtn').click()");await IN(at,12.2)
    await IN('lap()');assert await IN("D.media.currentTime")>12,'문장 반복이 끼어들었다';eq(await p.get_attribute('#trep','aria-pressed'),'false')
@test
async def 늦게_끝난_글자_추출이_다른_문서에_적히지_않는다(a):
    p,IN=await inner(a);await a.open(p,F/'long.pdf')
    await IN("(async()=>{const l=P.at(-1),v=await content(l);full=null;for(const x of P)x.paras=null;l.tc={then(k){window.GO=()=>k(v)}};window.JOB=ensure().then(()=>'끝',e=>e.message)})()");await p.wait_for_function('!!window.GO',timeout=20000)
    await a.open(p,('나.md','# 나\n\n나의 글'));await p.evaluate("GO()");r=await p.evaluate('JOB');eq([r,await IN("[P.some(x=>x.paras?.length),!!D.hist]")],['stale',[False,False]])
@test
async def 인쇄한_뒤_다른_문서를_인쇄하면_그_문서가_나온다(a):
    p=await a.new(w=900);await a.open(p,F/'a.hwpx');await p.evaluate("window.print=()=>dispatchEvent(new Event('afterprint'))");await p.evaluate("document.getElementById('topdf').click()");await p.wait_for_function("document.body.classList.contains('prt')");await p.wait_for_timeout(500)
    await a.open(p,('나.md','# 나\n\n나의 글'));await p.emulate_media(media='print');eq(await p.evaluate("[!!document.querySelector('#prt')?.getClientRects().length,!!document.getElementById('main')?.getClientRects().length]"),[False,True])
@test
async def 공유를_취소하면_내보낸_날을_적지_않는다(a):
    p=await a.new(init=("Object.defineProperty(navigator,'canShare',{value:()=>true});Object.defineProperty(navigator,'share',{value:async()=>{if(!window.SHARE)throw new DOMException('','AbortError')}})",));await p.click('#newnote');await p.fill('#enote','글');await p.wait_for_timeout(1200);await p.click('#eclose')
    async def out():await p.click('#move');await p.wait_for_timeout(300);await p.click('#vout');await p.wait_for_selector('#fdlg[open]');await p.wait_for_selector('#fshare:visible')
    await out();await p.click('#fshare');await p.wait_for_timeout(600);eq(await p.evaluate("localStorage.getItem('bkt')"),None,'취소했을 때')
    await p.evaluate('window.SHARE=1');await p.click('#fshare');await p.wait_for_timeout(600);assert await p.evaluate("localStorage.getItem('bkt')"),'공유했을 때';await p.evaluate("localStorage.removeItem('bkt')");await p.click('#fx')
    await out()
    async with p.expect_download():await p.click('#fdown')
    await p.wait_for_timeout(300);assert await p.evaluate("localStorage.getItem('bkt')"),'받았을 때'
FAILV="(()=>{const o=speechSynthesis.speak;speechSynthesis.speak=u=>{if(!u.volume)return;const e=window.BADV&&BADV(u.text);if(e){(window.TRY??=[]).push(u.text);return setTimeout(()=>u.onerror&&u.onerror({error:e}),10)}o(u)}})()"
@test
async def 낭독이_실패한_문장을_몰래_건너뛰지_않는다(a):
    T='\n\n'.join(f'문장 {i}번이다.'for i in range(1,9))
    async def go(bad,ms=60):p=await a.new(init=(voice(ms),FAILV));await a.open(p,('t.md',T));await p.evaluate('b=>{window.BADV=eval(b)}',bad);await p.click('#alb');await p.wait_for_timeout(3500);return p,await p.evaluate('SAID.map(x=>x[1])'),await p.evaluate('window.TRY||[]'),await p.inner_text('dialog[open]')
    p,said,tr,t=await go("()=>'voice-unavailable'");eq(said,[]);assert len(tr)<=3,('소리 없이 끝까지 넘겼다',len(tr));assert'음성'in t and'끝까지 읽었습니다'not in t,t[:200]
    p,said,tr,t=await go("t=>t.includes('3번')&&'synthesis-failed'");assert'문장 4번이다.'not in' '.join(said),('실패한 문장을 건너뛰었다',said);eq(len(tr),2,'한 번 더 해 본다');assert'소리를 내지 못했습니다'in t,t[:200]
    p,said,tr,t=await go("t=>t.includes('3번')&&!window.ONCE&&(window.ONCE=1)&&'synthesis-failed'");assert any('3번'in x for x in said)and any('8번'in x for x in said),said
    p,said,tr,t=await go("t=>t.includes('3번')&&'language-unavailable'");assert any('8번'in x for x in said),said;assert'건너뛰었습니다'in t,t[:300]
@test
async def 긴_글을_나누어도_줄바꿈을_더하지_않는다(a):
    for f in('qcopy.js',)if ED in('','kit','test')else('ask.js',):
        t=(ROOT/f).read_text(encoding='utf-8');i=t.index('function split(units){');j=t.index('\n}',i)+2;D=re.search(r'\bDOC=([\d.e]+)',t);z=re.search(r'const size=.*?;(?=\s|const|let)|size=(?:\(?\w+\)?)=>[^;\n]*',t)
        p=await a.new();r=await p.evaluate("([s,d])=>{const DOC=d,size=t=>new TextEncoder().encode(t).length;const split=eval('('+s+')');const L=['a'.repeat(d+5),('가나다\\n').repeat(3)+'b'.repeat(d+70000)+'\\n\\n끝',('𠀀'.repeat(20001)).repeat(3)];return L.map(t=>{const o=split([{n:1,t}]).flat().map(x=>x.t);return[o.length>1,o.join('').replace(/\\n/g,'')===t.replace(/\\n/g,''),o.join('').split('\\n').length<=t.split('\\n').length,o.every(x=>x.isWellFormed?x.isWellFormed():true)]})}",[t[i:j],float(D[1])if D else 180000]);eq(r,[[True]*4]*3,f)
@test
async def 빈_가로_사진은_나누지_않는다(a):
    p=await a.new();r=await p.evaluate("""async()=>{const F=await import(new URL('flat.js',document.baseURI));const mk=d=>{const c=document.createElement('canvas');c.width=1200;c.height=800;const x=c.getContext('2d');x.fillStyle='#f4f1ea';x.fillRect(0,0,1200,800);x.fillStyle='#222';x.font='22px serif';d(x);return c};
      const col=(x,l,n=20)=>{for(let i=0;i<n;i++)x.fillText('The quick brown fox jumps over the lazy',l,90+i*32)};const o=[];for(const d of[()=>{},x=>x.fillText('7',600,780),x=>{col(x,60);col(x,680)},x=>{col(x,60,4);col(x,680,4)}])o.push((await F.flatten(mk(d))).length);return o}""");eq(r,[1,1,2,2],'빈 쪽, 쪽 번호만, 두 면, 글이 적은 두 면')
@test
async def 만들다_실패해도_앞서_만든_것이_남는다(a):
    if ED:return'건너뜀: 원본에서만'
    import shutil,importlib,sys as S
    S.path.insert(0,str(R));B=importlib.import_module('build');E0,O0,R0=B.E,B.OUT,B.R;t=TMP/'b';shutil.rmtree(t,ignore_errors=True);(t/'e/x').mkdir(parents=True);(t/'o/x').mkdir(parents=True);(t/'o/x/앞서').write_text('있다');(t/'a.txt').write_text('hello');src=B.source
    try:
        B.E,B.OUT,B.R=t/'e',t/'o',t;B.source=lambda:['a.txt'];(t/'e/x/rules.txt').write_text('@ a.txt\n- 없는 글\n+ x\n')
        for rule in('@ a.txt\n- 없는 글\n+ x\n','@ a.txt\n- hello\n\n- hello\n+ 되살아남\n','엉뚱한 줄\n'):
            (t/'e/x/rules.txt').write_text(rule)
            try:B.make('x');raise AssertionError('실패해야 한다: '+rule)
            except B.Bad:pass
            assert(t/'o/x/앞서').exists(),'앞서 만든 것이 지워졌다'
        (t/'e/x/rules.txt').write_text('@ a.txt\n- hello\n');B.make('x');eq([(t/'o/x/a.txt').read_text(),(t/'o/x/앞서').exists(),sorted(x.name for x in(t/'o').iterdir())],['',False,['x']])
    finally:B.E,B.OUT,B.R=E0,O0,R0;B.source=src
# ---- 번역 대조, 녹음, 텍스트 찍기: 2026-12-27 외부 점검에서 나온 하자
async def inframe(a,loc='ko-KR',**k):  # 번역 대조의 안쪽 값을 PIN('식')으로 본다
    async def add(r):await r.fulfill(body=(ROOT/'pair.js').read_text(encoding='utf-8')+'\n;window.PIN=s=>eval(s);',content_type='text/javascript')
    return await a.new(loc,pre=lambda p:p.route(re.compile(r'/pair\.js'),add),**k)
async def fopen(p):
    await p.evaluate("document.getElementById('pairb').click()")
    for _ in range(100):
        f=next((f for f in p.frames if'pair.html'in f.url),None)
        if f and await f.evaluate('!!window.pairApi'):return f
        await p.wait_for_timeout(100)
@test
async def 완성도와_책임의_한계를_알린다(a):
    # 공개판은 프리뷰, 클로드에서 여는 판은 시험판이다. 서로 섞이지 않는지도 본다
    for loc,b,no,l in(('ko-KR','시험판','프리뷰','손해를 책임지지 않습니다'),('en-US','Beta','Preview','not liable'))if ED else(('ko-KR','프리뷰','시험판','손해를 책임지지 않습니다'),('en-US','Preview','Beta','not liable')):
        v=b+' '
        p=await a.new(loc=loc);await p.goto(U);await p.wait_for_function('window.moaShelf');await p.wait_for_timeout(500)
        assert await p.locator('h1 .beta').is_visible(),f'{loc} 이름 옆의 표시가 보이지 않는다';eq(await p.inner_text('h1 .beta'),b);assert l in await p.evaluate("document.querySelector('#adlg .legal').textContent"),f'{loc} 책임의 한계가 없다'
        t=await p.evaluate("document.querySelector('h1').textContent+document.querySelector('#adlg').textContent");assert no not in t,f'{loc} 다른 판의 이름 {no}이(가) 섞였다'
        if ED=='kit':t=await p.inner_text('#newer');assert('공개판'not in t and'모아글방 프리뷰(설치형)'in t)if loc=='ko-KR'else'MoaReads Preview (installable)'in t,'다른 판을 정식판처럼 부른다: '+t
        if not ED:t=await p.inner_text('#stage');assert re.match(re.escape(v)+r'\d+\.\d+ · \d{4}-\d\d-\d\d',t),t
@test
async def 녹음하기_전에_지킬_것을_알린다(a):
    if ED:return'건너뜀: 설치형에만 있다'
    p=await a.new(w=1200);await p.goto(U+'rec.html');await p.wait_for_function("!!document.querySelector('#rech,#recb')",timeout=15000);await p.evaluate("document.querySelector('#rech,#recb').click()");await p.wait_for_timeout(500);t=await p.inner_text('#recd')
    for x in('권리가 있는 소리만','개인적으로만','참여하지 않은 비공개 대화','먼저 알리십시오','이용약관','책임은 쓰는 사람'):assert x in t,f'녹음 창에 "{x}"가 없다'
FAKEMIC="()=>{const c=new AudioContext(),d=c.createMediaStreamDestination(),o=c.createOscillator();o.frequency.value=440;o.connect(d);o.start();navigator.mediaDevices.getUserMedia=async q=>{window.ASKED=q;return d.stream}}"
WAVE="async()=>{const f=moaSide.now,v=new DataView(await f.slice(0,44).arrayBuffer()),x=new Int16Array(await f.slice(44).arrayBuffer());let z=0;for(let i=1;i<x.length;i++)if(x[i-1]<0&&x[i]>=0)z++;return{name:f.name,rate:v.getUint32(24,true),sec:x.length/v.getUint32(24,true),hz:z/(x.length/v.getUint32(24,true)),max:Math.max(...x.slice(0,20000))}}"
@test
async def 마이크로_녹음해_연다(a):
    if ED:return'건너뜀: 설치형에만 있다'
    p=await a.new();await p.goto(U+'rec.html');await p.wait_for_selector('#recm');await p.evaluate(FAKEMIC);await p.locator('#recm').click();await p.wait_for_selector('#recd ul');t=await p.inner_text('#recd')
    for x in('동의를 받으십시오','참여하지 않은 비공개 대화','허락을 받으십시오','책임은 쓰는 사람','115MB','전송되지 않습니다'):assert x in t,f'마이크 녹음 창에 "{x}"가 없다'
    await p.locator('#recd button',has_text='녹음 시작').click();await p.wait_for_timeout(2500);assert await p.locator('#recbar').is_visible();assert await p.locator('#recdk').is_visible();eq((await p.evaluate('ASKED')).get('video'),None,'영상을 요구하지 않는다')
    b=await p.evaluate("(()=>{const r=document.querySelector('#recbar').getBoundingClientRect();return[r.left>=0,r.right<=innerWidth,r.bottom<=innerHeight]})()");eq(b,[True]*3,'폰에서 녹음 막대가 화면 안에 있다')
    await p.locator('#recbar button',has_text='잠시 멈춤').click();await p.wait_for_timeout(1500);await p.locator('#recbar button',has_text='이어서').click();await p.wait_for_timeout(1500)
    await p.locator('#recbar button',has_text='멈추고 저장').click();await p.wait_for_function("document.querySelector('#recd')?.innerText.includes('보관한 오디오')",timeout=20000)
    w=await p.evaluate(WAVE);eq(w['rate'],16000);assert 3<w['sec']<6.5 and abs(w['hz']-440)<12 and w['max']>1000,w;assert'빠졌습니다'not in await p.inner_text('#recd');eq(await p.evaluate(DB,'rec'),None,'보관한 뒤에는 임시 조각을 지운다')
@test
async def 마이크를_허용하지_않으면_까닭을_알린다(a):
    if ED:return'건너뜀: 설치형에만 있다'
    p=await a.new();await p.goto(U+'rec.html');await p.wait_for_selector('#recm');await p.evaluate("()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('x','NotAllowedError')}}")
    await p.locator('#recm').click();await p.locator('#recd button',has_text='녹음 시작').click();await p.wait_for_timeout(500);assert'마이크가 허용되지 않았습니다'in await p.inner_text('#recd')
@test
async def 마이크가_멈춘_사이_빠진_길이를_알린다(a):
    if ED:return'건너뜀: 설치형에만 있다'
    p=await a.new();await p.goto(U+'rec.html');await p.wait_for_selector('#recm');await p.evaluate(FAKEMIC)
    await p.evaluate("()=>{const A=window.AudioContext;window.AudioContext=function(o){return window.CTX=new A(o)}}");await p.locator('#recm').click();await p.locator('#recd button',has_text='녹음 시작').click();await p.wait_for_timeout(2000)
    await p.evaluate("CTX.suspend()");await p.wait_for_timeout(5000);await p.evaluate("document.dispatchEvent(new Event('visibilitychange'))");await p.wait_for_timeout(1500)
    assert'초가 빠졌습니다'in await p.inner_text('#recbar');eq(await p.evaluate('CTX.state'),'running');await p.locator('#recbar button',has_text='멈추고 저장').click();await p.wait_for_selector('#recd[open]');assert'초가 빠졌습니다'in await p.inner_text('#recd')
@test
async def 앞의_판이_남긴_녹음은_빠르기가_그대로다(a):
    if ED:return'건너뜀: 설치형에만 있다'
    p=await a.new();await p.goto(U+'rec.html');await p.wait_for_selector('#recm')
    await p.evaluate("()=>new Promise(k=>{const r=indexedDB.open('viewer');r.onsuccess=()=>{const t=r.result.transaction('kv','readwrite'),s=t.objectStore('kv');s.put({n:1,len:48000,title:'앞 판',at:1},'rec');s.put(new Blob([new Int16Array(48000)]),'rec:0');t.oncomplete=()=>{r.result.close();k()}}})")
    await p.locator('#recm').click();await p.wait_for_timeout(300);await p.locator('#recd button',has_text='되살리기').click();await p.wait_for_function("window.moaSide.now?.name==='앞 판.wav'",timeout=15000);w=await p.evaluate(WAVE);eq([w['rate'],w['sec']],[24000,2])
@test
async def 되살리지_않은_녹음을_덮지_않는다(a):
    if ED:return'건너뜀: 설치형에만 있다'
    p=await a.new(w=1200)
    if not await p.locator('#rech').count():await p.goto(U+'rec.html');await p.wait_for_function("!!document.querySelector('#rech,#recb')",timeout=15000)
    await p.evaluate("()=>new Promise(k=>{const r=indexedDB.open('viewer');r.onsuccess=()=>{const t=r.result.transaction('kv','readwrite'),s=t.objectStore('kv');s.put({n:3,len:24000*60,title:'앞 녹음',at:1},'rec');for(let i=0;i<3;i++)s.put(new Blob(['x']),'rec:'+i);t.oncomplete=()=>{r.result.close();k()}}})")
    await p.evaluate("()=>{const c=new AudioContext(),d=c.createMediaStreamDestination(),o=c.createOscillator();o.connect(d);o.start();navigator.mediaDevices.getDisplayMedia=async()=>d.stream}")
    await p.evaluate("document.querySelector('#rech,#recb').click()");await p.wait_for_timeout(500);go=p.locator('#recd button',has_text='녹음 시작')
    if await go.count():await go.click();await p.wait_for_timeout(1500)
    m=await p.evaluate(DB,'rec');eq([m['title'],m['n']],['앞 녹음',3]);assert'마치지 못한 녹음'in await p.inner_text('#recd')
    await p.locator('#recd button',has_text='지우기').click();await go.wait_for();await go.click();await p.wait_for_timeout(1200);assert await p.locator('#recbar').is_visible(),'지운 뒤에는 녹음이 시작되어야 한다'
def pdf(pages):  # pages: 글(줄 목록)이거나 JPEG
    O=[b'<</Type/Catalog/Pages 2 0 R>>',b'',b'<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];K=[]
    for q in pages:
        if isinstance(q,bytes):O.append(b'<</Type/XObject/Subtype/Image/Width 1240/Height 1754/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length %d>>stream\n'%len(q)+q+b'\nendstream');res=b'<</XObject<</I %d 0 R>>>>'%len(O);c=b'q 595 0 0 842 0 0 cm /I Do Q'
        else:res=b'<</Font<</F 3 0 R>>>>';c=b'BT /F 12 Tf 16 TL 70 770 Td '+b' '.join(b'(%s) Tj T*'%l.encode()for l in q)+b' ET'
        O.append(b'<</Length %d>>stream\n'%len(c)+c+b'\nendstream');O.append(b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources '+res+b'/Contents %d 0 R>>'%len(O));K.append(len(O))
    O[1]=b'<</Type/Pages/Kids[%s]/Count %d>>'%(b' '.join(b'%d 0 R'%k for k in K),len(K));o=b'%PDF-1.4\n';X=[]
    for i,x in enumerate(O,1):X.append(len(o));o+=b'%d 0 obj'%i+x+b'endobj\n'
    n=len(o);return o+b'xref\n0 %d\n0000000000 65535 f \n'%(len(O)+1)+b''.join(b'%010d 00000 n \n'%x for x in X)+b'trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF'%(len(O)+1,n)
WORDS='The study of religion begins with the people who live it and the words they use to describe it each day'.split()
def lines(k,n=12):return[' '.join(WORDS[(i*3+j+k)%len(WORDS)]for j in range(10))+'.'for i in range(n)]
def badpdf(good,wrong):  # good을 적었는데 유니코드 표가 wrong으로 읽게 하는 PDF. 글꼴을 넣지 않아 pdf.js는 화면에도 wrong을 그린다
    cs=sorted({c for l in good for c in l});M={}
    for g,w in zip(good,wrong):M.update(zip(g,w))
    tu=('/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange %d beginbfchar\n'%len(cs)+'\n'.join(f'<{ord(c):04X}> <{ord(M[c]):04X}>'for c in cs)+'\nendbfchar endcmap end end').encode()
    c=b'BT /F 12 Tf 16 TL 70 770 Td '+b' '.join(b'<%s> Tj T*'%l.encode('utf-16-be').hex().encode()for l in good)+b' ET';st=lambda b:b'<</Length %d>>stream\n'%len(b)+b+b'\nendstream'
    O=[b'<</Type/Catalog/Pages 2 0 R>>',b'<</Type/Pages/Kids[3 0 R]/Count 1>>',b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F 5 0 R>>>>/Contents 4 0 R>>',st(c),b'<</Type/Font/Subtype/Type0/BaseFont/HYSMyeongJo-Medium/Encoding/UniKS-UCS2-H/DescendantFonts[6 0 R]/ToUnicode 7 0 R>>',b'<</Type/Font/Subtype/CIDFontType0/BaseFont/HYSMyeongJo-Medium/CIDSystemInfo<</Registry(Adobe)/Ordering(Korea1)/Supplement 1>>/DW 1000/FontDescriptor 8 0 R>>',st(tu),b'<</Type/FontDescriptor/FontName/HYSMyeongJo-Medium/Flags 6/FontBBox[0 -148 1001 880]/ItalicAngle 0/Ascent 880/Descent -120/CapHeight 880/StemV 80>>']
    o=b'%PDF-1.4\n';X=[]
    for i,x in enumerate(O,1):X.append(len(o));o+=b'%d 0 obj'%i+x+b'endobj\n'
    n=len(o);return o+b'xref\n0 %d\n0000000000 65535 f \n'%(len(O)+1)+b''.join(b'%010d 00000 n \n'%x for x in X)+b'trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF'%(len(O)+1,n)
@test
async def 글자_정보가_잘못된_PDF를_그대로_옮기지_않는다(a):
    good=['단기카드대출 이용금액과 결제일을 안내합니다','청구 금액 4,286,517원 결제 예정일 확인'];cs=sorted({c for l in good for c in l if'가'<=c<='힣'})
    odd=[chr(c)for c in range(0xac00,0xd7a4)if len(chr(c).encode('euc-kr','ignore'))!=2];m={c:odd[i*97%len(odd)]for i,c in enumerate(cs)};wrong=[''.join(m.get(c,c)for c in l)for l in good]
    for l in('ko-KR','en-US'):
        p=await a.new(l);await a.open(p,('명세서.pdf',badpdf(good,wrong)));await p.evaluate("document.getElementById('conv').click()")
        await p.wait_for_selector('#pdlg[open]',timeout=15000);t=await p.inner_text('#pmsg2');assert('잘못'if l=='ko-KR'else'wrong')in t,t
        await p.check('[name=pw2][value=pic]');await p.click('#pgo');await p.wait_for_selector('#fdown',timeout=15000)
        async with p.expect_download()as d:await p.click('#fdown')
        z=unzip(pathlib.Path(await(await d.value).path()).read_bytes());x=z['word/document.xml'].decode();assert not any(w in x for w in set(m.values())),'깨진 글자가 들어갔다';assert'<w:drawing'in x,'쪽의 그림이 없다'
        eq(p.context.err,[])
    # 읽기, 전체 검색, 번역 대조에도 깨진 글자를 주지 않는다. 바른 글은 그대로 둔다
    r=await p.evaluate("""([w,g])=>{const f=s=>badText([{str:s}]);return[f(w),f(g),f('뷁 똠방각하 펲시콜라 '+g),f('The quick brown fox 123'),f('')]}""",[' '.join(wrong),' '.join(good)]);eq(r,[True,False,False,False,False])
    p=await a.new();await a.open(p,('바른글.pdf',badpdf(good,good)));await p.evaluate("document.getElementById('conv').click()");await p.wait_for_timeout(2500);eq(await p.locator('#pdlg[open]').count(),0,'바른 PDF를 의심했다');eq(p.context.err,[])
@test
async def 잘못된_글자를_그림과_견주어_되돌린다(a):
    if not online('https://cdn.jsdelivr.net/npm/utif@3.1.0/package.json'):return'건너뜀: 외부 부품을 받을 수 없는 곳'
    p=await a.new(net=True);await a.open(p,F/'wrong.pdf');await p.evaluate("document.getElementById('conv').click()");await p.wait_for_selector('#pdlg[open]',timeout=15000);await p.click('#pgo');await p.wait_for_selector('#fdown',timeout=110000)
    async with p.expect_download()as d:await p.click('#fdown')
    x=unzip(pathlib.Path(await(await d.value).path()).read_bytes())['word/document.xml'].decode();t=re.sub(r'\s','',re.sub('<[^>]+>','',x))
    for w in('4,286,517원','3,407,218','18,450,000','9,993,750','61,273','단기카드대출(현금서비스)','일부결제금액이월약정','이용가맹점','주식회사나래상점','솔빛(솔페이)','신용카드회원약관제47조에따라','포인트로카드이용대금이자동차감될예정입니다'):assert w in t,w
    assert x.count('<w:drawing')>=3,'도형으로 그린 제목이 빠졌다';assert'메아리페이'in t and'2026.10.04~2026.11.02'in t;assert x.count('<w:tbl>')>=2,'표가 풀어졌다';assert t.count('□')<=4,t.count('□');assert'604호'in t and'연휴·명절'in t,t[:300];eq(p.context.err,[])
@test
async def 명세서의_글과_그림을_제자리에_놓는다(a):
    # 지어낸 두 쪽짜리 명세서(place.pdf). 선 없는 표의 칸과 들여쓰기로 셈한 글의 왼쪽이나 오른쪽 끝이 PDF의 자리와 맞아야 한다
    p=await a.new();await a.open(p,F/'place.pdf');await p.evaluate("document.getElementById('conv').click()");await p.wait_for_selector('#fdown',timeout=40000)
    async with p.expect_download()as d:await p.click('#fdown')
    x=unzip(pathlib.Path(await(await d.value).path()).read_bytes())['word/document.xml'].decode();pg=re.search(r'<w:pgMar[^>]*w:right="(\d+)"[^>]*w:left="(\d+)"',x);L=int(pg[2])/20;at={};pics=[]
    def num(r,s):m=re.search(r,s);return int(m[1])/20 if m else 0
    for t in re.findall(r'<w:tbl>.*?</w:tbl>',x,re.S):
        for r in re.findall(r'<w:tr>.*?</w:tr>',t,re.S):
            q=L+num(r'<w:tblInd w:w="(\d+)"',t)
            for c in re.findall(r'<w:tc>.*?</w:tc>',r,re.S):
                w=num(r'<w:tcW w:w="(\d+)"',c);s=re.sub('<[^>]+>','',c).strip();at.setdefault(s,[]).append((q+num(r'<w:ind w:left="(\d+)"',c),q+w-num(r'<w:ind [^>]*w:right="(\d+)"',c),'w:jc w:val="right"'in c));q+=w
    # 글: (맞춘 쪽, PDF에서의 자리). 큰 숫자 셋은 저마다 제 칸의 오른쪽 끝에 있다
    for s,r,v in(('6,935',1,182),('4,208',1,357),('61,270',1,531),('대출금',0,338),('2,300만원',1,274),('3,407,218',1,553),('일부결제금액이월약정',0,338),('00001234',1,93),('72,430',1,318)):
        assert any(k==bool(r)and abs((hi if r else lo)-v)<5 for lo,hi,k in at.get(s,[])),(s,v,at.get(s))
    # 큰 숫자 셋은 한 줄에 나란히 있고, 두 쪽은 쪽을 나누어 시작하며, 받는 이의 이름과 우편번호는 이어 붙이지 않는다
    assert any(all(n in r for n in('4,208','61,270','6,935'))for r in re.findall(r'<w:tr>.*?</w:tr>',x,re.S));assert'w:val="Break"'in x,'쪽 나눔';assert not[1 for q in re.findall(r'<w:p>.*?</w:p>',x,re.S)if re.search(r'홍길동.*0 1',re.sub('<[^>]+>','',q))],'이름과 우편번호'
    eq(p.context.err,[])
    # 이름표가 도형인 두 표가 나란히 있고, 이름표 그림과 값이 저마다 제 칸에 하나씩 있다
    r=[[(re.sub('<[^>]+>','',c).strip()or'그림'*('<w:drawing'in c))for c in re.findall(r'<w:tc>.*?</w:tc>',r,re.S)]for r in re.findall(r'<w:tr>.*?</w:tr>',x,re.S)];r=[[c for c in q if c]for q in r];assert['그림','214,300','0','그림','10.00%','10.00%']in r and['그림','286,730','그림','246,730','246,730']in r,[q for q in r if'10.00%'in q or'246,730'in q]
    # 앱에서 연 DOCX에서도 같은 자리에 보이는지 잰다
    if not online('https://cdn.jsdelivr.net/npm/utif@3.1.0/package.json'):return'DOCX 화면은 건너뜀'
    p=await a.new(net=True);await a.open(p,('자리.docx',pathlib.Path(await(await d.value).path()).read_bytes()));await p.wait_for_function("moa.state().kind==='docx'",timeout=30000);await p.wait_for_timeout(800)
    r=await p.evaluate("""()=>{const S=[...document.querySelectorAll('#pages section.docx')],o={n:S.length,h:S.map(s=>Math.round(s.scrollHeight/s.offsetWidth*595))};S.slice(0,2).forEach((s,i)=>{const b=s.getBoundingClientRect(),k=595/b.width,w=document.createTreeWalker(s,4);for(let n;n=w.nextNode();){const t=n.textContent.trim();if(t.length<3)continue;const g=document.createRange();g.selectNodeContents(n);const q=g.getBoundingClientRect();(o[i+t]??=[]).push([q.left-b.left,q.right-b.left,(q.top+q.bottom)/2-b.top].map(v=>Math.round(v*k)))}});return o}""")
    eq(r['n'],3,'쪽 수');bad=[]
    for i,s,v,right,y in((0,'4,208',357,1,574),(0,'61,270',531,1,574),(0,'대출금',338,0,354),(0,'3,407,218',553,1,354),(0,'※명세서는',50,0,262),(0,'*고객님의',42,0,736),(1,'메아리페이',200,0,64),(1,'50,405원',553,1,76),(1,'5,541,180',318,1,250),(1,'246,730',458,1,368)):
        L=[q for k,l in r.items()if k.startswith(str(i)+s)for q in l]
        if not any(abs(q[1 if right else 0]-v)<9 and abs(q[2]-y)<26 for q in L):bad.append((s,v,y,L))
    assert not bad,(bad,r['n'],r['h']);return str((r['n'],r['h']))
@test
async def 다른_앱으로_옮겨도_변환이_이어진다(a):
    # 화면이 가려지면 브라우저는 화면 그리기 신호(requestAnimationFrame)를 주지 않고 타이머를 1초에 한 번으로 늦춘다. 그 상태를 흉내 낸다
    H="""(()=>{let off=false;const R=window.requestAnimationFrame.bind(window),S=window.setTimeout.bind(window);window.requestAnimationFrame=f=>R(t=>{if(!off)f(t)});window.setTimeout=(f,ms,...x)=>S(f,off?Math.max(1000,ms||0):ms,...x);Object.defineProperty(document,'hidden',{get:()=>off});Object.defineProperty(document,'visibilityState',{get:()=>off?'hidden':'visible'});window.AWAY=v=>{off=v;document.dispatchEvent(new Event('visibilitychange'))}})()"""
    p=await a.new(init=[H]);await a.open(p,F/'place.pdf');await p.evaluate("AWAY(true);document.getElementById('conv').click()")
    try:await p.wait_for_function("document.getElementById('fdlg').open",timeout=25000,polling=300)
    except Exception:raise AssertionError('가려진 동안 멈췄다')
    # 끝난 뒤에는 잡아 둔 것을 놓는다
    eq(await p.evaluate("(async()=>{AWAY(false);await new Promise(r=>setTimeout(r,200));return[moaStay.busy(),(await navigator.locks.query()).held.filter(l=>l.name==='moakit-work').length]})()"),[0,0]);eq(p.context.err,[])
@test
async def 선_없는_거래_내역을_줄마다_표로_옮긴다(a):
    p=await a.new();await a.open(p,F/'ledger.pdf');await p.evaluate("document.getElementById('conv').click()");await p.wait_for_selector('#fdown',timeout=20000)
    msg=await p.inner_text('#fmsg')
    async with p.expect_download()as d:await p.click('#fdown')
    x=unzip(pathlib.Path(await(await d.value).path()).read_bytes())['word/document.xml'].decode();rows=[[re.sub('<[^>]+>','',c).strip()for c in re.findall(r'<w:tc>.*?</w:tc>',r,re.S)]for r in re.findall(r'<w:tr[ >].*?</w:tr>',x,re.S)];rows=[[c for c in r if c]for r in rows]
    for w in(['26.10.19','본인305','주식회사 나래상점','27,480','27,480'],['26.11.02','본인305','솔빛(솔페이)','3,275','3,275'],['장기카드대출 합계','768,750','21,384','9,993,750'],['단기카드대출 한도발생일','2026.11.18']):assert w in rows,(w,rows)
    eq(re.sub('<[^>]+>','',x).count('316,400'),1,'겹쳐 찍은 글');eq(p.context.err,[])
    # 칸 구조가 다른 두 표를 묶지 않고, 값만 늘어선 쪽을 두 단으로 가르지 않으며, 바코드 글꼴은 글로 옮기지 않는다
    for w in(['본인','메아리페이','****-****-****-417*','1건','789,634원'],['할부/해외이용','카드이용 한도내','단기카드대출','5,518,362'],['26.10.08','본인62*','앱카드현금서비스','4,700,000','4,700,000','61,273']):assert w in rows,(w,rows)
    assert'LJJIBKKIAL'not in x and'<w:drawing'in x,'바코드'
    # 옮기지 못한 글이 있으면 알리고 그 쪽의 그림을 끝에 붙인다
    assert'글로 옮기지 못한 내용이 있습니다'in msg and'다 옮기지 못한 쪽의 그림'in x,'말없이 빠뜨렸다'
    # 보통 글은 표로 바꾸지도, 빠졌다고 하지도 않는다
    p=await a.new();await a.open(p,F/'long.pdf');await p.evaluate("document.getElementById('conv').click()");await p.wait_for_selector('#fdown',timeout=30000)
    async with p.expect_download()as d:await p.click('#fdown')
    x=unzip(pathlib.Path(await(await d.value).path()).read_bytes())['word/document.xml'].decode();eq(['<w:tbl>'in x,'다 옮기지 못한 쪽'in x,p.context.err],[False,False,[]])
@test
async def 클로드에게_글자와_쪽을_확인받는다(a):
    if ED!='ask':
        p=await a.new();eq(await p.locator('#faib').count(),0,'문답판에만 있다');return
    if not online('https://cdn.jsdelivr.net/npm/utif@3.1.0/package.json'):return'건너뜀: 외부 부품을 받을 수 없는 곳'
    p=await a.new(net=True,init=["window.SENT=[];const S=async(m,o)=>{const q=m[0].content;SENT.push([q,o.images.length]);return{truncated:false,text:q.includes('JSON')?'{\"1\":\"\"}':'## 이용내역\\n| 날짜 | 가맹점 | 금액 |\\n|---|---|---|\\n| 26.10.19 | 주식회사 나래상점 | 27,480 |\\n| 25.03.14 | 든든론 플러스(거치식환) | 768,751 |'}};S.limits=async()=>({images:true});window.claude={use:async n=>n==='sample'?S:null}"])
    await a.open(p,F/'wrong.pdf');await p.evaluate("document.getElementById('conv').click()");await p.wait_for_selector('#pdlg[open]',timeout=15000);await p.click('#pgo');await p.wait_for_selector('#faib',state='visible',timeout=110000);await p.click('#faib')
    await p.wait_for_selector('#fxg button img');eq(await p.evaluate('SENT.length'),0,'누르기 전에 보냈다');await p.click('#fxgo');await p.wait_for_function("SENT.length===1&&document.getElementById('fxm').textContent.length>10")
    await p.click('#fxdlg .fxt button >> nth=1');await p.wait_for_function("document.getElementById('fxgo')&&!document.getElementById('fxgo').disabled");eq(await p.evaluate('SENT.length'),1);await p.click('#fxgo');await p.wait_for_selector('#fxr')
    t=await p.inner_text('#fxr');assert'든든론 플러스(거치식상환)'in t,t;eq(await p.evaluate("[...document.querySelectorAll('#fxr mark')].map(x=>x.textContent)"),['768,751'],'PDF에 없는 숫자');await p.click('#fxb .pick');await p.wait_for_selector('#fdlg[open]',timeout=60000);assert'초벌'in await p.inner_text('#fmsg');eq(p.context.err,[])
@test
async def 그림으로_된_쪽을_빠뜨리지_않는다(a):
    import base64
    net=online('https://cdn.jsdelivr.net/npm/utif@3.1.0/package.json')is not None;p=await a.new(net=net)
    j=base64.b64decode((await p.evaluate("""()=>{const c=document.createElement('canvas');c.width=1240;c.height=1754;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1240,1754);x.fillStyle='#000';x.font='30px serif';['Judgment demands commitment to the world.','A second line about careful reasoning.','The machine does not care about truth.','Only persons answer for what they say.'].forEach((t,i)=>x.fillText(t,140,200+i*44));return c.toDataURL('image/jpeg',.95)}""")).split(',')[1])
    b=list(pdf([lines(0),j,lines(5),[]]));r=await p.evaluate("async b=>{const R=await import(new URL('pair-read.js',document.baseURI));const r=await R.readPdf(new Uint8Array(b).buffer,()=>{},()=>true,'en');return{t:r.list.map(x=>x.t).join(' '),part:r.part,lack:r.lack}}",b)
    if net:assert'commitment'in r['t']and'reasoning'in r['t'],r['t'][:400];eq(r.get('part'),[2])
    else:eq(r.get('lack'),[2],'읽지 못한 쪽을 알려야 한다')
    r=await p.evaluate("async b=>{const R=await import(new URL('pair-read.js',document.baseURI));const r=await R.readPdf(new Uint8Array(b).buffer,()=>{},()=>true,'en');return[r.lack??null,r.part??null,r.ocr]}",list(pdf([lines(0),[],lines(5)])));eq(r,[None,None,False],'빈 쪽은 읽지 않는다')
@test
async def 되풀이되는_본문을_지우지_않는다(a):
    p=await a.new();r=await p.evaluate("""async()=>{const R=await import(new URL('pair-read.js',document.baseURI)),L=(t,y,x=60)=>({x,r:x+400,y,t,n:t.split(' ').length,c:100});
      const mk=(top,gap)=>Array.from({length:6},(_,i)=>[L(top(i),100),...Array.from({length:12},(_,k)=>L(`쪽 ${'가나다라마바'[i]} 본문 ${'일이삼사오육칠팔구십'[k%10]} 줄에 적힌 서로 다른 글이 이어진다`,100+gap+k*20))]);
      const n=(p,w)=>R.paragraphs(p).list.map(x=>x.t).join(' ').split(w).length-1;
      return[n(mk(()=>'그대는 어디에서 와서 어디로 가는가?',20),'그대는 어디에서'),n(mk(()=>'나는 그 물음에 아직 답하지 못한다.',20),'나는 그 물음에'),n(mk(i=>`제3장 인공지능의 약속 ${i+41}`,20),'인공지능의 약속'),n(mk(()=>'The Promise of Artificial Intelligence',34),'Promise'),n(mk(()=>'This chapter was first given as a lecture.',50),'lecture')]}""");eq(r,[6,6,0,0,0],'물음, 문장, 머리글 셋')
@test
async def 글을_고쳐도_메모와_각주가_제자리에_있다(a):
    p=await inframe(a);f=await pair(a,p,'One.\n\nTwo.\n','판단은 중요하다. 그리고 판단은 책임이다.\n\n둘째 문단이다.\n')
    async def go(x,y,new,at=None):
        return await f.evaluate("([x,y,v,at])=>{window.A=[x,y,v,at];return PIN(`(()=>{const [x,y,v,at]=A,id=P.ord[0],o='판단은 중요하다. 그리고 판단은 책임이다.';P.S[id].t=o;P.memos=[{id:'m',seg:id,a:x,b:y,t:'메모'}];P.notes=at==null?[]:[{id:'n0',seg:id,at,ko:{n:1,t:'주'}}];fixer(id);document.getElementById('tfix').value=v;document.getElementById('fsave').click();const m=P.memos[0],n=P.notes[0];return [m.a==null?null:P.S[id].t.slice(m.a,m.b),n?P.S[id].t.slice(0,n.at):null]})()`)}",[x,y,new,at])
    eq(await go(0,2,'올바른 판단은 중요하다. 그리고 판단은 책임이다.'),['판단',None]);eq(await go(14,16,'올바른 판단은 매우 중요하다. 그리고 판단은 책임이다.',9),['판단','올바른 판단은 매우 중요하다.'])
    eq(await go(0,2,'결정은 중요하다. 그리고 판단은 책임이다.'),['결정',None],'고른 말 자체를 고침');eq(await go(4,7,'판단은 책임이다.'),[None,None],'고른 말을 지움')
    eq(await go(14,16,'올바른 판단은 중요하다. 그러나 판단은 책임이다!'),['판단',None],'여러 곳을 고침')
@test
async def 취소한_짝짓기는_열리지_않는다(a):
    p=await inframe(a);await p.route(re.compile(r'hanzi\.json'),lambda r:asyncio.ensure_future(late(r)))
    async def late(r):await asyncio.sleep(1.5);await r.fulfill(body='{"py":{},"pt":{}}',content_type='application/json')
    f=await fopen(p);await f.set_input_files('#fsrc',str(mk('s.txt','子曰學而時習之不亦說乎有朋自遠方來不亦樂乎')));await f.set_input_files('#ftr',str(mk('t.txt','The Master said, is it not a pleasure to learn and to practise what you have learned.')));await f.click('#start');await p.wait_for_timeout(500);await f.click('#cancel');await p.wait_for_timeout(2500)
    eq([await f.locator('.row').count(),await p.evaluate('moaPair.count()')],[0,0])
@test
async def 메모_초안이_다른_문서에_나타나지_않는다(a):
    p=await inframe(a);f=await pair(a,p);op="PIN(`memo({seg:P.ord[0],a:0,b:2})`)"
    await f.evaluate(op);await f.fill('#tmemo','가 문서의 초안');await p.keyboard.press('Escape');await p.wait_for_timeout(200);await f.evaluate(op);eq(await f.input_value('#tmemo'),'가 문서의 초안','같은 자리에서는 이어진다');await p.keyboard.press('Escape')
    await f.evaluate("PIN(`memo({seg:P.ord[0],a:0,b:3})`)");eq(await f.input_value('#tmemo'),'','다른 자리');await p.keyboard.press('Escape');await f.evaluate("document.getElementById('back').click()")
    await f.set_input_files('#fsrc',str(mk('b.md','Another.\n\nText.\n')));await f.set_input_files('#ftr',str(mk('c.md','다른 문서.\n\n글이다.\n')));await f.click('#start');await f.wait_for_selector('.row');await f.evaluate(op);eq(await f.input_value('#tmemo'),'','다른 문서')
@test
async def 잘린_번역에_표시가_남는다(a):
    p=await inframe(a);r=await p.evaluate("""async()=>{const A=await import(new URL('pair-ai.js',document.baseURI)),o=[];let n=0;const s=async()=>{if(n++)throw{code:'rate_limited'};return{text:'[[1]] whole one [[2]] partial tw',truncated:true}};
      try{await A.translate(s,[{t:'가'},{t:'나'}],'en',[],{signal:new AbortController().signal,onStep(){},onPart:(i,t,d)=>o.push([i,t,d])})}catch(e){o.push(e.code)}return o}""");eq(r,[[0,'whole one',True],[1,'partial tw',False],'rate_limited'])
    f=await pair(a,p);r=await f.evaluate("PIN(`(()=>{const p={ai:1,ord:['a','b','c'],S:{a:{t:'온전한 글'},b:{t:'잘린 글',w:1},c:{t:'…'}},rows:[{k:['a']},{k:['b']},{k:['c']}]};settle(p);return [p.S.a.t,p.S.b.t,p.S.c.t,p.rows.map(r=>r.chk||0),'w'in p.S.b]})()`)");eq(r,['온전한 글','잘린 글 …(번역이 여기서 끊김)','(번역하지 못함)',[0,1,1],False])
@test
async def 대역_문서에_각주와_짝_없는_번역이_들어간다(a):
    import zipfile,io
    p=await inframe(a);f=await pair(a,p);b=await f.evaluate("""PIN(`(async()=>{P.S.x1={t:'번역자의 해설 문단'};P.ord.push('x1');P.rows.push({e:[],k:['x1'],end:1});P.notes=[{id:'n0',en:{n:1,p:1,t:'Original note'},ko:{n:1,t:'번역된 각주'},seg:P.ord[0],at:2},{id:'n1',ko:{n:2,t:'옮긴이 주'},seg:P.ord[1],at:1}];P.memos=[{id:'m',note:'n0',seg:P.ord[0],a:null,b:null,t:'각주 메모'}];const u=new Uint8Array(await(await twoCol()).arrayBuffer());return [...u]})()`)""")
    t=zipfile.ZipFile(io.BytesIO(bytes(b))).read('word/document.xml').decode();miss=[w for w in('번역자의 해설 문단','Original note','번역된 각주','옮긴이 주','각주 1','고양이가 앉았다')if w not in t];eq(miss,[])
@test
async def 읽지_못한_사진의_자리에_표시가_남는다(a):
    p=await a.new(w=900);J="""async()=>{const c=document.createElement('canvas');c.width=c.height=20;c.getContext('2d').fillRect(0,0,20,20);const b=await new Promise(k=>c.toBlob(k,'image/jpeg'));
      const pg=t=>({img:b,text:t,raw:t,K:[],A:[],lines:t.split('\\n').map((s,i)=>({x:50,r:900,y:100+i*40}))});return{scan:'ke',title:'시험',L:[{id:1,st:'ok',rot:0,img:b,P:[pg('첫째 면의 글이 여기까지 이어지고\\n둘째 줄도 있으며')]},{id:2,st:'err',why:'읽지 못함',rot:0,img:b,P:[]},{id:3,st:'ok',rot:0,img:b,P:[pg('셋째 면의 글이 이어진다\\n마지막 줄이다.')]}]}}"""
    async def add(r):await r.fulfill(body=re.sub(r'  const plain=o=>',lambda m:"  window.SHOT=async(s)=>{S=s;R=await import(at('pair-read.js'));list();d.showModal();};window.MADE=()=>made();\n"+m[0],(ROOT/'shot.js').read_text(encoding='utf-8'),count=1),content_type='text/javascript')
    p=await a.new(pre=lambda p:p.route(re.compile(r'/shot\.js'),add),w=900);await p.evaluate("async()=>{await SHOT(await(%s)())}"%J);r=await p.evaluate('MADE().list.map(x=>x.t)');eq(len(r),3,r);assert'2번째 면'in r[1],r
    k=p.locator('#sdlg button',has_text='보관하고 열기');await k.click();await p.wait_for_timeout(500);assert'읽지 못한 사진이 1장'in await p.inner_text('#sdlg'),'알리지 않았다';eq(await p.evaluate('moaShelf.docs.length'),0);await k.click();await p.wait_for_function('moaShelf.docs.length===1',timeout=15000);assert'2번째 면'in await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join(' '))")
# ---- 형식별 해석: 2026-12-27 외부 점검에서 나온 하자
def zipped(d):
    import zipfile,io
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w')as z:
        for k,v in d.items():z.writestr(k,v)
    return b.getvalue()
def unzip(b):
    import zipfile,io
    z=zipfile.ZipFile(io.BytesIO(bytes(b)));return{n:z.read(n)for n in z.namelist()}
async def mods(p,*l):
    d=''if'ko'in await p.evaluate('document.documentElement.lang||"ko"')else'en/'
    for x in l:await p.add_script_tag(url=U+(x if x.startswith('lib/')else d+x))
def epub(files,spine,nav=None):
    M=''.join(f'<item id="i{i}" href="{n}" media-type="application/xhtml+xml"{chr(32)+chr(112)+"roperties=" + chr(34)+"nav"+chr(34) if n==nav else ""}/>'for i,n in enumerate(files));K=list(files)
    return zipped({'mimetype':'application/epub+zip','META-INF/container.xml':'<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>','c.opf':f'<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>책</dc:title></metadata><manifest>{M}</manifest><spine>'+''.join(f'<itemref idref="i{K.index(n)}"/>'for n in spine)+'</spine></package>',**{n:f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>{t}</body></html>'for n,t in files.items()}})
BIND="async b=>{const r=await Book.bind([{file:new File([new Uint8Array(b)],'책.epub')}]);return[...new Uint8Array(await r.arrayBuffer())]}"
@test
async def 전자책을_묶어도_장과_링크가_남는다(a):
    p=await a.new();await mods(p,'lib/jszip.min.js','book.js')
    z=unzip(await p.evaluate(BIND,list(epub({'T/Chapter.xhtml':'<p>큰 장</p>','T/chapter.xhtml':'<p>작은 장</p>'},['T/Chapter.xhtml','T/chapter.xhtml']))));t=b' '.join(z.values()).decode('utf-8','ignore');assert'큰 장'in t and'작은 장'in t,list(z)
    o=z['book.opf'].decode();R=re.findall(r'idref="([^"]+)"',o);eq(len(set(R)),2,o)
    z=unzip(await p.evaluate(BIND,list(epub({'nav.xhtml':'<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol><li><a href="a.xhtml">첫 장</a></li></ol></nav><p id="here">원래 차례</p>','a.xhtml':'<p><a href="nav.xhtml#here">차례로</a></p>'},['nav.xhtml','a.xhtml'],'nav.xhtml'))))
    assert'원래 차례'in z['nav.xhtml'].decode(),list(z);opf=re.search(r'full-path="([^"]+)"',z['META-INF/container.xml'].decode())[1];h=re.search(r'href="([^"]+)"[^>]*properties="nav"',z[opf].decode())[1];assert h!='nav.xhtml'and'첫 장'in z[h].decode(),h
def xlsx(rows,cols='',merges=''):
    N='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    return zipped({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>','_rels/.rels':f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="{R}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        'xl/workbook.xml':f'<workbook {N} xmlns:r="{R}"><sheets><sheet name="가" sheetId="1" r:id="r1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="{R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>','xl/worksheets/sheet1.xml':f'<worksheet {N}>{cols}<sheetData>{rows}</sheetData>{merges}</worksheet>'})
@test
async def 표_파일을_바르게_읽는다(a):
    p=await a.new();S=lambda r,t:f'<c r="{r}" t="inlineStr"><is><t>{t}</t></is></c>'
    await a.open(p,('따옴표.csv','"이름;직책;부서",나이\n홍길동,60\n김철수,55\n'));eq(await p.evaluate("[...document.querySelectorAll('.sh tr')].slice(1).map(r=>[...r.querySelectorAll('td')].map(x=>x.textContent).filter(Boolean))"),[['이름;직책;부서','나이'],['홍길동','60'],['김철수','55']])
    await a.open(p,('쌍반점.csv','이름;나이\n"가,나,다";3\n'));eq(await p.evaluate("[...document.querySelectorAll('.sh td')].map(x=>x.textContent).filter(Boolean)"),['이름','나이','가,나,다','3'])
    T="[...document.querySelectorAll('.sh tr')].map(r=>[...r.querySelectorAll('td')].map(x=>x.textContent+(x.colSpan>1?'/'+x.colSpan:'')))"
    await a.open(p,('합침.xlsx',xlsx(f'<row r="1">{S("A1","연구보고서")}{S("D1","끝")}</row><row r="2">{S("B2","가")}{S("C2","나")}{S("D2","다")}</row>','<cols><col min="1" max="1" width="9" hidden="1"/></cols>','<mergeCells count="1"><mergeCell ref="A1:C1"/></mergeCells>')));eq((await p.evaluate(T))[1:],[['연구보고서/2','끝'],['가','나','다']])
    await a.open(p,('행숨김.xlsx',xlsx(f'<row r="1" hidden="1">{S("A1","제목")}</row><row r="2">{S("B2","나")}</row>','','<mergeCells count="1"><mergeCell ref="A1:A2"/></mergeCells>')));eq((await p.evaluate(T))[1:],[['제목','나']])
    await a.open(p,('숨김.xlsx',xlsx(f'<row r="1">{S("A1","보임")}{S("BYB1","숨김")}</row>','<cols><col min="2" max="16384" width="9" hidden="1"/></cols>')));t=await p.evaluate("document.querySelector('.sh').textContent");assert'보임'in t and'숨김'not in t,t[:80]
    await a.open(p,('수식.xlsx',xlsx('<row r="1"><c r="A1"><f>1+1</f><v>2</v></c><c r="B1"><f>IF(1=1,100,"")</f></c><c r="C1"><f>1+2</f></c></row>')));await p.evaluate("document.getElementById('info')?.click()");eq(await p.evaluate("Xls.parse&&JSZip?1:0"),1)
    eq(await p.evaluate("async b=>{const m=await Xls.parse(await JSZip.loadAsync(new Uint8Array(b)));return[m.blank,m.raw]}",list(xlsx('<row r="1"><c r="A1"><f>1+1</f><v>2</v></c><c r="B1"><f>IF(1=1,100,"")</f></c><c r="C1"><f>1+2</f></c></row>'))),[1,1],'결과를 모르는 빈칸, 식을 보인 칸')
@test
async def 고쳐도_문서의_다른_글자가_그대로다(a):
    p=await a.new();await mods(p,'lib/jszip.min.js','edit.js');W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    d=list(zipped({'word/document.xml':f'<w:document xmlns:w="{W}"><w:body><w:p><w:r><w:t xml:space="default">나랏말\ue100미 듕귁에 달아</w:t></w:r></w:p></w:body></w:document>'}))
    r=await p.evaluate("""async b=>{const d=await Edit.open(new Uint8Array(b).buffer,'a.docx'),it=()=>Edit.paras(d),x=()=>new XMLSerializer().serializeToString(d.parts[0].dom),t=()=>it().map(i=>Edit.text(d,i)),t0=t(),x0=x();
      Edit.commit(d,it()[0],t0[0].replace('달아','달라'));const t1=t();Edit.undo(d);const same=x()===x0;Edit.commit(d,it()[0],t0[0].replace(' 달아','\\n달아'));return[t0,t1,same,t()]}""",d)
    eq(r,[['나랏말\ue100미 듕귁에 달아'],['나랏말\ue100미 듕귁에 달라'],True,['나랏말\ue100미 듕귁에','달아']])
@test
async def 넓은_표의_열을_버리지_않는다(a):
    p=await a.new();await mods(p,'lib/jszip.min.js','lib/pako.min.js','conv.js');await p.wait_for_function("typeof Hwp!=='undefined'")
    r=await p.evaluate("""async b=>{const m=await Hwp.parse(new Uint8Array(b).buffer),P=m.sections[0].paras,q=P.find(x=>x.items?.some(i=>i.t||i.text))||P[0],cell=(c,cs,t)=>({r:0,c,rs:1,cs,w:20,h:12,ps:t?[{...q,items:q.items.map(i=>typeof i.t==='string'?{...i,t}:typeof i.text==='string'?{...i,text:t}:i)}]:[]});
      P.push({...q,items:[{table:{cols:150,rows:1,w:400,cells:[...Array.from({length:62},(_,i)=>cell(i,1,'칸'+i+'끝')),cell(62,3,'걸친칸'),...Array.from({length:85},(_,i)=>cell(65+i,1,'칸'+(65+i)+'끝'))]}}]});
      const o=await Conv.docx(m,'t');return[o.lost.wide,[...new Uint8Array(await o.blob.arrayBuffer())]]}""",list((F/'a.hwpx').read_bytes()))
    x=unzip(r[1])['word/document.xml'].decode();eq(r[0],1);miss=[i for i in[*range(62),*range(65,150)]if f'칸{i}끝'not in x];eq(miss,[]);eq(x.count('걸친칸'),1);eq([len(re.findall('<w:gridCol',t))for t in re.findall(r'<w:tblGrid>.*?</w:tblGrid>',x)][-3:],[63,63,24])
@test
async def 사용법이_열린다(a):
    for l,t in(('ko-KR','소리로 읽기'),('en-US','Read aloud')):
        p=await a.new(l)
        if ED or l!='ko-KR':await p.click('#help')
        else:await p.goto(U+'?help=text')
        await p.wait_for_function('moa.state().key',timeout=20000);await p.wait_for_timeout(500);assert t in await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join(' '))")
# ---- 시험판에서 옮긴 것(2026-12-28): 압축파일과 TXT, 보이는 곳부터 낭독, 원문만 보기, 구절에 질문하기, 받은 답 복사
def oldzip(items):  # 한글 윈도가 만드는 것처럼 이름을 CP949로 적고 UTF-8 표시를 하지 않은 ZIP
    import struct,zlib
    o=b'';c=b''
    for n,b in items:
        n=n.encode('cp949');h=struct.pack('<HHHHHIIIHH',20,0,0,0,33,zlib.crc32(b),len(b),len(b),len(n),0);c+=b'PK\x01\x02'+struct.pack('<H',20)+h+struct.pack('<HHHII',0,0,0,0,len(o))+n;o+=b'PK\x03\x04'+h+n+b
    return o+c+b'PK\x05\x06'+struct.pack('<HHHHIIH',0,0,len(items),len(items),len(c),len(o),0)
@test
async def 뒤로_간_다음에_기록을_새로_쌓지_않는다(a):
    # 뒤로 간 다음 쌓은 기록은 이용자가 누르지 않은 것이라 크롬이 건너뛰고 앱을 닫는다. 도구로는 건너뛰는 것까지 흉내 낼 수 없어, 단계마다 기록이 미리 쌓였는지 본다
    p=await a.new();await p.evaluate("()=>{window.PUSH=0;const f=history.pushState.bind(history);history.pushState=(...x)=>{PUSH++;f(...x)}}");await p.click('#pairb')
    for _ in range(80):
        f=next((x for x in p.frames if'pair.html'in x.url),None)
        if f and await f.evaluate('!!window.pairApi'):break
        await p.wait_for_timeout(100)
    d=lambda:p.evaluate("[history.state?.d||0,PUSH,document.getElementById('trdlg').open]")
    A,B=str(mk('원.txt','One fine day.\n\nIt rained.\n')),str(mk('역.txt','어느 맑은 날.\n\n비가 왔다.\n')) # 다시 쓰면 브라우저가 고른 뒤에 바뀐 파일로 보고 읽지 않는다
    async def work():
        await f.set_input_files('#fsrc',A);await f.set_input_files('#ftr',B);await p.wait_for_timeout(200);await f.click('#start');await f.wait_for_function("!document.getElementById('work').hidden&&!!document.querySelector('.row')");await p.wait_for_timeout(400)
    await work();eq(await d(),[2,2,True],'작업 화면');await p.go_back();await p.wait_for_timeout(500);eq(await d(),[1,2,True],'목록');assert not await f.is_visible('#work')
    await p.go_back();await p.wait_for_timeout(500);eq(await d(),[0,2,False],'첫 화면')
    # 화면의 단추로 닫으면 기록도 줄고, Esc로도 한 단계씩 돌아간다
    await p.click('#pairb');await p.wait_for_timeout(400);await work();await f.click('#back');await p.wait_for_timeout(600);eq((await d())[0],1,'단추로 닫기')
    await work();await p.keyboard.press('Escape');await p.wait_for_timeout(600);eq([(await d())[0],await f.is_visible('#work')],[1,False],'Esc');await f.click('h1');await p.keyboard.press('Escape');await p.wait_for_timeout(600);eq((await d())[::2],[0,False],'Esc로 닫기')
    if ED=='test' and (ROOT/'lib/modern.json').exists():
        await p.click('#modb');await f.click('.mnat button >> nth=0');await p.wait_for_timeout(500);eq((await d())[0],2,'나라');await f.locator('.cw:visible button.go').first.click();await f.wait_for_selector('.row');await p.wait_for_timeout(500);n=(await d())[1]
        for k in(3,2,1):eq((await d())[0],k,'근대문학');await p.go_back();await p.wait_for_timeout(500)
        eq(await d(),[0,n,False],'근대문학에서 첫 화면')
@test
async def 틀_안에서도_뒤로_가기가_한_단계씩_돌아간다(a):
    # claude.ai 링크처럼 다른 주소의 틀 안에 넣는다. 도구의 go_back은 새로 읽지 않는 이동을 기다리다 멈추므로 기록을 직접 옮긴다
    V=U.replace('localhost','127.0.0.1');p=await a.new();c=p.context;await c.route(lambda u:u.startswith(V),lambda r:r.continue_())
    await p.goto(U+'before');await p.goto(U+'framed');f=next(x for x in p.frames if x!=p.main_frame);await f.wait_for_function('window.moaGuard&&window.moaPair');S=await c.new_cdp_session(p)
    async def back():
        h=await S.send('Page.getNavigationHistory');await S.send('Page.navigateToHistoryEntry',{'entryId':h['entries'][h['currentIndex']-1]['id']});await p.wait_for_timeout(700)
        assert len(p.frames)>1,'앱이 닫혔다'
        return await f.evaluate("(i=>[!i('empty').hidden?'첫 화면':'문서',!i('fbar').hidden,document.body.classList.contains('asking')])(x=>document.getElementById(x))")
    await f.set_input_files('#file',str(mk('뒤로.md',MD)));await f.wait_for_function("moa.state().name==='뒤로.md'");await p.wait_for_timeout(300)
    await f.click('#find');await p.wait_for_timeout(300);eq(await back(),['문서',False,False],'검색 닫기')
    if ED=='ask':await f.click('#askb');await p.wait_for_timeout(400);eq(await back(),['문서',False,False],'묻기 닫기')
    eq(await back(),['첫 화면',False,False],'문서 닫기')
    # 단추로 닫으면 쌓은 기록이 남지 않는다: 다음 뒤로는 앞의 쪽으로 간다
    await f.set_input_files('#file',str(mk('뒤로2.md',MD)));await f.wait_for_function("moa.state().name==='뒤로2.md'");await p.wait_for_timeout(300);await f.click('#home');await p.wait_for_timeout(700)
    h=await S.send('Page.getNavigationHistory');eq(h['entries'][h['currentIndex']-1]['url'].endswith('before'),True,'남은 기록')
@test
async def 고르는_창에서_돌아오면_기다리라고_알린다(a):
    AND='Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
    for l,w,hint in(('ko-KR','받는 중입니다','몇 초'),('en-US','Receiving','few seconds')):
        p=await a.new(l,user_agent=AND);assert hint in await p.inner_text('#waitn');M="document.getElementById('msg').hidden?'':document.getElementById('msg').textContent"
        go=lambda n:p.evaluate("n=>dispatchEvent(new Event(n))",n)
        async def pick(sel):
            async with p.expect_file_chooser() as fc:await p.click(sel)
            return await fc.value
        c=await pick('#empty label[for=file]');await go('focus');await p.wait_for_timeout(500);eq(await p.evaluate(M),'','창을 떠나기 전')
        await go('blur');await go('focus');await p.wait_for_timeout(500);assert w in await p.evaluate(M),await p.evaluate(M)
        await c.set_files(str(mk('기다림.md',MD)));await p.wait_for_function("moa.state().name==='기다림.md'");await p.wait_for_timeout(300);assert w not in await p.evaluate(M)
        # 고르지 않고 닫으면 안내가 남지 않는다. 곧바로 닫으면 나오지도 않는다
        await p.click('#home');await pick('#empty label[for=file]');await go('blur');await go('focus');await p.wait_for_timeout(500);assert w in await p.evaluate(M)
        X="document.getElementById('file').dispatchEvent(new Event('cancel',{bubbles:true}))";await p.evaluate(X);eq(await p.evaluate(M),'','취소')
        await pick('#empty label[for=file]');await go('blur');await go('focus');await p.evaluate(X);await p.wait_for_timeout(500);eq(await p.evaluate(M),'','바로 취소')
    p=await a.new();eq(await p.locator('#waitn').count(),0,'안드로이드가 아니면 첫 화면에 적지 않는다')
@test
async def 폴더_목록에_열_수_있는_형식이_모두_나온다(a):
    p=await a.new(w=1300,h=850);X=sorted(set(re.findall(r'(?:^|,)(\.[a-z0-9]+)(?=,|$)',await p.get_attribute('#file','accept'))));assert len(X)>30,X
    d=TMP/'자료함';d.mkdir(exist_ok=True);(d/'글.txt').write_text('하나다.\n\n둘이다.\n');(d/'묶음.zip').write_bytes(oldzip([('속글.md',MD.encode())]))
    for x in X:
        if x not in('.smi','.srt','.vtt','.ass','.ssa'):(d/f'견본{x}').write_bytes(b'x') # 자막은 소리와 동영상에 붙으므로 목록에 나오지 않는다
    await p.set_input_files('#sdir',str(d));await p.wait_for_selector('#sfold li button');N=await p.evaluate("[...document.querySelectorAll('#sfold .dgo span')].map(x=>x.textContent)")
    eq(sorted({f.name for f in d.iterdir()}-set(N)),[],'목록에서 빠진 것')
    await p.click('#sfold .dgo:has-text("글.txt")');await p.wait_for_function("moa.state().name==='글.txt'")
    await p.click('#sfold [data-k=zip]');eq(await p.locator('#sfold .dgo').count(),5,'압축파일만')
    await p.click('#sfold .dgo:has-text("묶음.zip")');await p.click('#zdlg button:has-text("속글.md")');await p.wait_for_function("moa.state().name==='속글.md'")
@test
async def 압축파일에서_문서를_골라_연다(a):
    for l,w in(('ko-KR','문서 3개'),('en-US','3 documents')):
        p=await a.new(l);await p.set_input_files('#file',str(mk('묶음.zip',oldzip([('자료/첫째 글.txt','하나다.\n\n둘이다.\n'.encode()),('자료/둘째.md',MD.encode()),('자료/셋째.hwpx',(F/'a.hwpx').read_bytes()),('자료/그림.png',b'x')]))));await p.wait_for_selector('#zdlg[open]');t=await p.inner_text('#zdlg');assert w in t and'첫째 글.txt'in t,t[:200]
        for n,k in(('첫째 글.txt','둘이다'),('셋째.hwpx','한글 시험')):
            await p.locator('#zlst button',has_text=n).click();await p.wait_for_function('n=>moa.state().key&&moa.state().name===n',arg=n,timeout=20000);await p.wait_for_timeout(300);assert k in await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join(' '))"),n;await p.evaluate("document.getElementById('zbtn').click()");await p.wait_for_selector('#zdlg[open]')
        await p.locator('#zdlg footer button').last.click();eq(p.context.err,[])
    p=await a.new()
    for n,b,w in(('빈.zip',oldzip([('a.exe',b'x')]),'열 수 있는 문서나 그림이 없습니다'),('a.rar',b'Rar!\x1a\x07\x00'+bytes(60),'ZIP과 LZH만 열 수 있습니다')):
        await p.set_input_files('#file',str(mk(n,b)));await p.wait_for_timeout(900);assert w in await p.inner_text('body'),n;eq(await p.evaluate('moa.state().key'),'',n)
    await a.open(p,F/'a.hwpx');await a.open(p,('t.xlsx',xlsx('<row r="1"><c r="A1" t="inlineStr"><is><t>표도 그대로</t></is></c></row>')));eq(p.context.err,[])
@test
async def 텍스트_파일을_연다(a):
    p=await a.new();await a.open(p,('글.txt','첫 줄이다.\r\n둘째 줄 <b>태그가 아니다</b>.\r\n\r\n# 제목이 아니다'.encode('cp949')));t=await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join('|'))");assert all(x in t for x in('첫 줄이다.','<b>태그가 아니다</b>','# 제목이 아니다')),t
    await p.click('#dkeep');await p.wait_for_function("moaShelf.docs.length===1");await p.reload();await p.wait_for_function('window.moaShelf');await p.get_by_role('button',name='글.txt').first.click();await p.wait_for_function("moa.state().name==='글.txt'")
@test
async def 보이는_곳부터_읽고_읽던_곳에_돌아온다(a):
    T='\n\n'.join(f'{i}번째 문단이다. '+'긴 글을 채운다. '*12 for i in range(1,41))
    p=await a.new(init=[voice()]);await a.open(p,('긴.md',T));await a.read(p);eq((await p.evaluate('SAID[0][1]')),'1번째 문단이다.','맨 위에서는 처음부터');await p.evaluate('moaAloud.close()');await p.wait_for_timeout(300)
    await p.evaluate("(()=>{const e=[...document.querySelectorAll('main p')].find(x=>x.textContent.startsWith('20번째')),m=document.getElementById('main');m.scrollTop+=e.getBoundingClientRect().top-m.getBoundingClientRect().top-8;SAID.length=0})()");await p.wait_for_timeout(400);await a.read(p);n=int(re.match(r'\d+',await p.evaluate('SAID[0][1]'))[0]);assert 19<=n<=21,('보이는 문단이 아니다',n)
    await p.evaluate('SAID.length=0;MS=8');await p.locator('#alct button').nth(5).click();await p.wait_for_function("SAID.some(x=>x[1].startsWith('30번째'))||!moaAloud.on",timeout=20000);await p.evaluate('MS=60000');await p.wait_for_timeout(100);await p.evaluate('moaAloud.close()');await p.wait_for_timeout(500)
    last=await p.evaluate("SAID.map(x=>x[1]).filter(x=>/^\\d+번째/.test(x)).at(-1)");assert await p.evaluate("""w=>{const m=document.getElementById('main').getBoundingClientRect(),r=[...document.querySelectorAll('main p')].find(x=>x.textContent.startsWith(w)).getBoundingClientRect();return r.bottom>m.top&&r.top<m.bottom}""",last),('읽던 곳이 보이지 않는다',last);eq(p.context.err,[])
@test
async def 원문만_보기(a):
    for l,v in(('ko-KR','원문만 보기'),('en-US','Original only')):
        p=await a.new(l,init=[voice()]);f=await pair(a,p);n=await f.locator('.row .tr').count();await f.select_option('#mview',label=v);eq([await f.locator('.row').count(),await f.locator('.row .tr').count()],[3,0],'번역을 접는다');await p.wait_for_timeout(500);await f.click('#loud');await p.wait_for_function('SAID.length>0');eq(await p.evaluate('SAID[0][1]'),'The cat sat.','원문을 읽는다');await p.evaluate('moaAloud.close()')
        await f.select_option('#mview','');eq(await f.locator('.row .tr').count(),n,'되돌아온다');eq(p.context.err,[])
@test
async def 고른_구절에_질문하고_답을_복사한다(a):
    AI="window.SENT=[];window.CB='';Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{(parent===window?window:parent).CB=t}}});if(parent===window)window.claude={use:async k=>k!=='sample'?null:Object.assign(async(t,o)=>{SENT.push(t);if(window.FAIL)throw{code:'rate_limited'};o?.onText?.({text:'답의 앞'});return{text:'고양이는 **앉아** 있다.'}},{json:async()=>[]})};"
    p=await inframe(a,init=[AI]);f=await pair(a,p)
    if ED not in('ask','test'):eq(await f.evaluate("[PIN('!!sample'),document.getElementById('pick').hidden]"),[False,True],'클로드가 없는 판에는 나오지 않는다');return
    await f.evaluate("PIN(`(async()=>{sample=await link()})()`)");SEL="(()=>{const n=[...document.querySelectorAll('.row')][1].querySelector('.src p').firstChild,r=new Range();r.selectNodeContents(n);const s=getSelection();s.removeAllRanges();s.addRange(r)})()"
    await f.evaluate(SEL);await f.wait_for_selector('#pick:not([hidden])');await f.click('#pkask');await f.wait_for_selector('#dask[open]');assert'앞뒤 문단이 클로드로 전송됩니다'in await f.inner_text('#dask');await p.evaluate('window.FAIL=1');await f.fill('#taq','왜 비가 왔나?');await f.click('#asend');await p.wait_for_timeout(900);eq(await f.input_value('#taq'),'왜 비가 왔나?','답을 받지 못하면 질문이 남는다')
    await p.evaluate('window.FAIL=0;SENT.length=0');await f.evaluate(SEL);await f.wait_for_selector('#pick:not([hidden])');await f.click('#pkask');await f.click('#asend');await f.wait_for_function("document.querySelector('.syn .com')?.textContent.includes('앉아 있다')");t=await p.evaluate('SENT[0]');assert all(x in t for x in('왜 비가 왔나?','The cat sat.','It rained all day.','We went home late.','온종일 비가 왔다.')),t[-600:]
    assert'질문: 왜 비가 왔나?'in await f.inner_text('.syn');await f.get_by_role('button',name='복사',exact=True).click();await p.wait_for_timeout(200);c=await p.evaluate('CB');assert'고양이는 앉아 있다.'in c and'AI 답변'in c,c
    await f.get_by_role('button',name='다른 곳에 물을 글로 복사').click();await p.wait_for_timeout(200);c=await p.evaluate('CB');assert all(x in c for x in('근거를 들어 검토','It rained all day.','왜 비가 왔나?','고양이는 앉아 있다.')),c
    await p.wait_for_timeout(900);w=await p.evaluate("moaPair.dump().then(d=>d.list[0].p.syn.map(x=>x.q))");eq(w,['왜 비가 왔나?'],'작업과 함께 저장된다');eq(p.context.err,[])
# ---- 그림 묶음(2026-12-28): 만화와 영인본처럼 그림이 든 ZIP, CBZ
def png(w,h,c=(200,60,60),c2=None):  # 왼쪽 반은 c, 오른쪽 반은 c2
    import zlib,struct
    row=b'\0'+bytes(c)*(w//2)+bytes(c2 or c)*(w-w//2);k=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d));return b'\x89PNG\r\n\x1a\n'+k(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+k(b'IDAT',zlib.compress(row*h))+k(b'IEND',b'')
WID="[...document.querySelectorAll('#pages .im')].map(e=>Math.round(parseFloat(e.style.width)))"
@test
async def 그림만_든_압축은_이름순으로_이어_본다(a):
    N=[10,2,1,11,3];items=[(f'만화 1권/{i}.png',png(300+i,400))for i in N]+[('만화 1권/ComicInfo.xml',b'<x/>'),('__MACOSX/만화 1권/._1.png',b'x')]
    for l in('ko-KR','en-US'):
        p=await a.new(l);await p.set_input_files('#file',str(mk('만화.cbz',oldzip(items))));await p.wait_for_function('moa.state().pages===5',timeout=20000);await p.wait_for_timeout(300);eq(await p.evaluate(WID),[301,302,303,310,311],'이름순');eq(await p.evaluate('moa.state().name'),'만화.cbz');assert not await p.is_visible('#msg'),await p.inner_text('#msg')
        await p.click('#dkeep');await p.wait_for_function("moaShelf.docs.length===1");eq(await p.evaluate('moaShelf.docs[0].name'),'만화.cbz');await p.reload();await p.wait_for_function('window.moaShelf');await p.get_by_role('button',name='만화.cbz').first.click();await p.wait_for_function('moa.state().pages===5');eq(await p.evaluate(WID),[301,302,303,310,311],'보관한 뒤');eq(await p.evaluate('moa.state().name'),'만화.cbz');assert'보관됨'in await p.inner_text('#dkeep')or l!='ko-KR';eq(p.context.err,[])
@test
async def 문서와_그림이_섞인_압축은_목록에서_고른다(a):
    p=await a.new();inner=oldzip([('b.png',png(320,400)),('a.png',png(310,400))]);await p.set_input_files('#file',str(mk('섞임.zip',oldzip([('글.md',MD.encode()),('사진/2.png',png(302,400)),('사진/1.png',png(301,400)),('속.cbz',inner)]))));await p.wait_for_selector('#zdlg[open]');t=await p.inner_text('#zdlg');assert'그림 2장 이어 보기'in t and'문서 2개'in t and'뺐습니다'not in t,t[:200]
    await p.click('#zpics');await p.wait_for_function('moa.state().pages===2&&moa.state().name==="섞임.zip"');eq(await p.evaluate(WID),[301,302]);await p.evaluate("document.getElementById('zbtn').click()");await p.wait_for_selector('#zdlg[open]');await p.locator('#zlst button',has_text='속.cbz').click();await p.wait_for_function('moa.state().name==="속.cbz"');eq(await p.evaluate(WID),[310,320],'압축 속의 압축')
    await a.open(p,('ok.md',MD));eq(p.context.err,[])
    b=bytearray(oldzip([('1.png',png(301,400)),('2.png',png(302,400))]));b[60]^=255;await p.set_input_files('#file',str(mk('깨짐.zip',bytes(b))));await p.wait_for_timeout(1500);t=await p.inner_text('#msg');assert'못했습니다'in t or await p.evaluate('moa.state().pages')==2,t
@test
async def 표시를_남긴_그림_묶음은_차례를_지킨다(a):
    p=await a.new();F=[str(mk(f'{i}.png',png(300+i,400)))for i in(3,1,2)];go=lambda:p.set_input_files('#file',F)
    await go();await p.wait_for_function('moa.state().pages===3');eq(await p.evaluate(WID),[301,302,303],'처음에는 이름순')
    import hashlib;h=hashlib.sha256()
    for f in F:x=pathlib.Path(f);d=x.read_bytes();h.update(f'{x.name}|{len(d)}|'.encode()+d[:1<<20]+d[-(1<<16):])
    await p.evaluate("k=>localStorage.setItem('mark:'+k,JSON.stringify([{id:'a',n:1,rect:[.1,.1,.2,.2]}]))",h.hexdigest()[:32]);await p.reload();await p.wait_for_function('window.moaGuard');await go();await p.wait_for_function('moa.state().pages===3');await p.wait_for_timeout(300);eq(await p.evaluate(WID),[303,301,302],'앞의 판에서 남긴 차례');eq(await p.evaluate('moaMark.list.length'),1)
@test
async def 그림이_많으면_근처의_것만_올린다(a):
    p=await a.new();await p.set_input_files('#file',str(mk('많음.cbz',oldzip([(f'{i:03d}.png',png(300,900))for i in range(1,61)]))));await p.wait_for_function('moa.state().pages===60',timeout=30000);await p.wait_for_timeout(600);on="[...document.querySelectorAll('#pages .im img')].map((e,i)=>e.getAttribute('src')&&i+1).filter(Boolean)"
    L=await p.evaluate(on);assert 1 in L and len(L)<8,L;await p.evaluate('moa.go(40)');await p.wait_for_timeout(700);L=await p.evaluate(on);assert 40 in L and 1 not in L and len(L)<10,L;eq(await p.evaluate('moa.state().here'),40);assert await p.evaluate("document.querySelectorAll('#pages .im img')[39].naturalWidth")==300
    await p.click('#half');await p.wait_for_timeout(600);eq(await p.evaluate('moa.state().here'),40,'반쪽보기로 바꾸어도');L=await p.evaluate("[...document.querySelectorAll('#pages .im img')].filter(e=>e.naturalWidth).length");assert 0<L<16,L;eq(p.context.err,[])
@test
async def 반쪽보기를_오른쪽_면부터(a):
    p=await a.new();f=str(mk('고서.zip',oldzip([(f'{i}.png',png(1000,700,(200,0,0),(0,0,200)))for i in(1,2)])));S="[...document.querySelectorAll('#pages .pg')].map(b=>{const r=b.getBoundingClientRect(),i=b.querySelector('.im').getBoundingClientRect();return i.left<r.left-5?'오':'왼'}).join('')"
    async def go():await p.set_input_files('#file',f);await p.wait_for_function('moa.state().pages===2');await p.wait_for_timeout(300)
    await go();assert not await p.is_visible('#rtl');await p.click('#half');await p.wait_for_timeout(300);eq(await p.evaluate(S),'왼오왼오');await p.click('#rtl');await p.wait_for_timeout(300);eq([await p.evaluate(S),await p.get_attribute('#rtl','aria-pressed')],['오왼오왼','true'])
    await p.reload();await p.wait_for_function('window.moaGuard');await go();await p.click('#half');await p.wait_for_timeout(300);eq(await p.evaluate(S),'오왼오왼','문서마다 기억한다');await p.click('#rtl');await p.wait_for_timeout(300);eq(await p.evaluate(S),'왼오왼오');await p.click('#page');assert not await p.is_visible('#rtl');eq(p.context.err,[])
    await a.open(p,F/'long.pdf');await p.click('#half');await p.click('#rtl');await p.wait_for_timeout(900);assert await p.evaluate("document.querySelectorAll('#pages canvas').length")>0,'PDF에서도 그려진다'
# ---- 창이 여럿일 때와 읽기가 실패할 때(v2026-12-28.2에서 재현한 하자)
def tone(k=9,sec=2):
    import struct,math
    b=b''.join(struct.pack('<h',int(3000*math.sin(i/k)))for i in range(8000*sec));return b'RIFF'+struct.pack('<I',36+len(b))+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,8000,16000,2,16)+b'data'+struct.pack('<I',len(b))+b
async def twice(p):q=await p.context.new_page();q.on('pageerror',lambda e:p.context.err.append(str(e)));await q.goto(p.url);await q.wait_for_function('window.moaGuard&&window.moaPair');await q.wait_for_timeout(500);return q
SIZE="k=>new Promise(o=>{const r=indexedDB.open('viewer');r.onsuccess=()=>{const q=r.result.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>{r.result.close();o(q.result?.size??null)}}})"
ONCE="s=>{const G=IDBObjectStore.prototype.get,R=RegExp(s);let n=0;IDBObjectStore.prototype.get=function(k){if(R.test(k)&&!n++)throw new DOMException('잠깐의 오류','UnknownError');return G.call(this,k)}}"
async def sounds(p,*n):
    await p.set_input_files('#file',[str(mk(x+'.wav',tone(5+i)))for i,x in enumerate(n)]);await p.wait_for_function("!document.getElementById('keep').hidden&&!document.getElementById('keep').disabled",timeout=15000);await p.wait_for_timeout(300)
@test
async def 한_번_못_읽어도_보관본을_지우지_않는다(a):
    for l in('ko-KR','en-US'):
        p=await a.new(l);await a.open(p,('one.md',MD));await p.click('#dkeep');await p.wait_for_function('moaShelf.docs.length===1');await p.click('#home');await p.evaluate(ONCE,'^d[0-9a-f]{8}');await p.locator('#dlist .dgo').click();await p.wait_for_timeout(700)
        eq(len(await p.evaluate(DB,'docs')),1,'문서 목록');await p.locator('#dlist .dgo').click();await p.wait_for_function("moa.state().name==='one.md'",timeout=10000)
        p=await a.new(l);await sounds(p,'가');await p.evaluate("document.getElementById('keep').click()");await p.wait_for_timeout(1000);k=(await p.evaluate(DB,'tunes'))[0]['pre']+'0';n=await p.evaluate(SIZE,k);assert n
        await p.reload();await p.wait_for_function('window.moaGuard');await p.wait_for_timeout(500);await p.evaluate(ONCE,r'^m\d+:');await p.locator('#tlist .dgo').click();await p.wait_for_timeout(900)
        eq([len(await p.evaluate(DB,'tunes')),await p.evaluate(SIZE,k)],[1,n],'소리 사본');await p.locator('#tlist .dgo').click();await p.wait_for_function("moa.state().name.includes('가')",timeout=10000);eq(p.context.err,[])
@test
async def 사본이_정말_없으면_목록에서_뺀다(a):
    DEL="k=>new Promise(o=>{const r=indexedDB.open('viewer');r.onsuccess=()=>{const t=r.result.transaction('kv','readwrite');t.objectStore('kv').put(null,k);t.oncomplete=()=>{r.result.close();o()}}})"
    p=await a.new();await a.open(p,('one.md',MD));await p.click('#dkeep');await p.wait_for_function('moaShelf.docs.length===1');await p.click('#home');await p.evaluate(DEL,'d'+(await p.evaluate(DB,'docs'))[0]['id']);await p.locator('#dlist .dgo').click();await p.wait_for_timeout(700);eq(await p.evaluate(DB,'docs'),[])
    p=await a.new();await sounds(p,'가','나','다');await p.evaluate("document.getElementById('keep').click()");await p.wait_for_timeout(1200);k=(await p.evaluate(DB,'tunes'))[0]['pre'];await p.reload();await p.wait_for_function('window.moaGuard');await p.wait_for_timeout(500)
    await p.evaluate(DEL,k+'1');await p.locator('#tlist .dgo').click();await p.wait_for_function("moaSide.Q&&moaSide.Q.list.length===2",timeout=10000);eq(len(await p.evaluate(DB,'tunes')),1,'일부만 없으면 남은 것을 연다')
    await p.reload();await p.wait_for_function('window.moaGuard');await p.wait_for_timeout(500);await p.evaluate(DEL,k+'0');await p.evaluate(DEL,k+'2');await p.locator('#tlist .dgo').click();await p.wait_for_timeout(700);eq(await p.evaluate(DB,'tunes'),[]);eq(p.context.err,[])
@test
async def 두_창에서_보관하고_글을_써도_남는다(a):
    for l in('ko-KR','en-US'):
        p=await a.new(l);await a.open(p,('one.md',MD));await p.click('#dkeep');await p.wait_for_function('moaShelf.docs.length===1');await p.click('#home');q=await twice(p)
        await a.open(p,('two.md',MD+'둘'));await p.click('#dkeep');await p.wait_for_function('moaShelf.docs.length===2');await q.wait_for_function('moaShelf.docs.length===2',timeout=5000)
        await q.locator('#dlist .dgo').last.click();await q.wait_for_timeout(700);eq(len(await p.evaluate(DB,'docs')),2,'열기만 했다')
        async def note(x,t):await x.click('#newnote');await x.locator('#enote').fill(t);await x.wait_for_timeout(1300)
        await p.click('#home');await q.click('#home');await note(p,'첫 창의 글');await note(q,'둘째 창의 글');eq(sorted(x['text']for x in await p.evaluate(DB,'notes')),['둘째 창의 글','첫 창의 글'])
        await p.locator('#enote').fill('첫 창의 글을 고침');await p.wait_for_timeout(1200);eq(sorted(x['text']for x in await p.evaluate(DB,'notes')),['둘째 창의 글','첫 창의 글을 고침'],'제 창에서 거듭 고친 것은 하나로 남는다')
        await q.click('#eclose');await q.locator('#nlist .dgo').first.click();await q.locator('#enote').fill('둘째 창에서 고침');await p.locator('#enote').fill('첫 창에서 또 고침');await p.wait_for_timeout(1500);T=[x['text']for x in await p.evaluate(DB,'notes')];assert'둘째 창에서 고침'in T and'첫 창에서 또 고침'in T,T;eq(p.context.err,[])
@test
async def 두_창에서_칠한_표시가_모두_남는다(a):
    L="()=>JSON.parse(localStorage.getItem('mark:'+moa.state().key)||'[]').map(m=>m.time)"
    for l in('ko-KR','en-US'):
        p=await a.new(l);q=await twice(p);f=str(mk('a.wav',tone()))
        for x in(p,q):await x.set_input_files('#file',f);await x.wait_for_function("moa.state().key&&!document.getElementById('mnow').hidden",timeout=15000);await x.wait_for_timeout(300)
        async def mark(x,t):await x.evaluate("t=>{document.querySelector('audio,video').currentTime=t}",t);await x.wait_for_timeout(300);await x.evaluate("document.getElementById('mnow').click()");await x.wait_for_timeout(300)
        await mark(p,.3);await mark(q,1.5);eq(await p.evaluate(L),[.3,1.5]);eq(await p.evaluate('moaMark.list.length'),2,'첫 창에도 보인다')
        await q.evaluate("document.getElementById('mundo').click()");await q.wait_for_timeout(200);eq(await p.evaluate(L),[.3],'되돌리기는 제 표시만')
        await p.evaluate("document.getElementById('mundo').click()");await p.wait_for_timeout(200);eq(await p.evaluate(L),[.3],'다른 창이 바꾼 뒤에는 옛 상태로 되돌리지 않는다');eq(p.context.err,[])
@test
async def 보관하는_중에_새_창을_열어도_사본이_온전하다(a):
    for l in('ko-KR','en-US'):
        p=await a.new(l);await sounds(p,'가','나','다');await p.evaluate("()=>{const A=Blob.prototype.arrayBuffer;let n=0;File.prototype.arrayBuffer=async function(){if(++n===3)await new Promise(r=>setTimeout(r,4000));return A.call(this)}}")
        await p.evaluate("document.getElementById('keep').click()");await p.wait_for_timeout(800);q=await twice(p);await sounds(q,'라');await q.evaluate("document.getElementById('keep').click()");await q.wait_for_timeout(400);eq(await p.evaluate(DB,'tunes'),None,'한 창이 끝나기 전에는 다른 창이 보관하지 않는다')
        for _ in range(40):
            if await p.evaluate(DB,'tunes'):break
            await p.wait_for_timeout(200)
        k=(await p.evaluate(DB,'tunes'))[0];assert all([await p.evaluate(SIZE,k['pre']+str(i))for i in range(3)]),'빈 사본';await p.wait_for_timeout(300);await q.evaluate("document.getElementById('keep').click()");await q.wait_for_timeout(1200);eq(len(await p.evaluate(DB,'tunes')),2,'끝난 뒤에는 보관된다');eq(p.context.err,[])
@test
async def 보관하다_끊긴_찌꺼기만_치운다(a):
    PUT="([k,v])=>new Promise(o=>{const r=indexedDB.open('viewer');r.onsuccess=()=>{const t=r.result.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>{r.result.close();o()}}})"
    p=await a.new();await sounds(p,'가');await p.evaluate("document.getElementById('keep').click()");await p.wait_for_timeout(1000);k=(await p.evaluate(DB,'tunes'))[0]['pre'];await p.evaluate(PUT,['mpart',{'pre':k,'n':1}]);await p.reload();await p.wait_for_timeout(1200);assert await p.evaluate(SIZE,k+'0'),'목록에 오른 것을 지웠다'
    await p.evaluate(PUT,['m9:0','찌꺼기']);await p.evaluate(PUT,['mpart',{'pre':'m9:','n':1}]);await p.reload();await p.wait_for_timeout(1200);eq([await p.evaluate(DB,'m9:0'),await p.evaluate(DB,'mpart')],[None,None])
@test
async def 번역_대조를_저장하지_못하면_알린다(a):
    for l,w in(('ko-KR','저장하지 못했습니다'),('en-US','Could not save')):
        p=await a.new(l);fr=await pair(a,p);await p.wait_for_timeout(600)
        await fr.evaluate("()=>{document.getElementById('toast').hidden=true;const P=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){const r=P.apply(this,a);r.addEventListener('success',()=>this.transaction.abort());return r}}")
        await fr.locator('#mview').select_option('1');await p.wait_for_timeout(1200);assert not await fr.evaluate("document.getElementById('toast').hidden"),'알리지 않았다';assert w in await fr.inner_text('#toast')
@test
async def 이름에서_꼬리가_떨어진_글을_연다(a):
    for l in('ko-KR','en-US'):
        p=await a.new(l)
        async def go(n,t,ty='application/octet-stream'):await p.set_input_files('#file',{'name':n,'mimeType':ty,'buffer':t if isinstance(t,bytes)else t.encode()});await p.wait_for_timeout(700);return await p.evaluate("moa.state().name"),await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join(' ')).catch(()=>'')")
        for n in('설명서','설명서.md (1)','설명서.md.bin','설명서.md ','1000125482'):
            r=await go(n,MD);assert r[0]==n.strip()or r[0]==n,(n,r);assert'돈오(頓悟)와 점수'in r[1]and'#'not in r[1],(n,r)
        r=await go('메모','첫 줄이다.\n둘째 줄이다.');assert'둘째 줄'in r[1],r
        r=await go('옛글.txt (2)','가나다 옛 글자'.encode('cp949'));assert'가나다'in r[1],r
        # 보관했다가 다시 열어도 같다
        await go('설명서',MD);await p.click('#dkeep');await p.wait_for_function('moaShelf.docs.length===1');await p.click('#home');await p.locator('#dlist .dgo').click();await p.wait_for_function("moa.state().name==='설명서'")
        await p.click('#home')
        for b in(bytes(range(256))*8,b'\x7fELF\x02\x01\x01\0'+b'a'*200,'가나다'.encode('cp949')*50):
            await go('모름',b);assert'모름'in await p.inner_text('#msg'),'글이 아닌 것은 열지 않고 이름을 알린다'
        eq(p.context.err,[])
# ---- 폴더에 저장. 폴더 고르는 창은 자동으로 누를 수 없으므로 브라우저 안의 가짜 폴더를 내준다
PICKDIR="window.PICK=0;window.showDirectoryPicker=async()=>{PICK++;if(window.NOPICK)throw new DOMException('','AbortError');return(await navigator.storage.getDirectory()).getDirectoryHandle('문서',{create:true})}"
LS="async()=>{const o={},go=async(d,p)=>{for await(const[n,h]of d.entries())if(h.kind==='file')o[p+n]=(await(await h.getFile()).text()).slice(0,40);else await go(h,p+n+'/')};await go(await navigator.storage.getDirectory(),'');return o}"
@test
async def moa_폴더에_저장한다(a):
    for l,ok,dup in(('ko-KR','저장했습니다','이미'),('en-US','Saved in','already')):
        p=await a.new(l,init=[PICKDIR]);assert not await p.is_visible('#dsave');await a.open(p,('글.md','첫째'));await p.evaluate('window.NOPICK=1');await p.click('#dsave');await p.click('#dirgo');await p.wait_for_timeout(300);assert await p.inner_text('#dirmsg'),'고르지 않은 것을 알린다';await p.click('#dirno');eq(await p.evaluate(LS),{},'그만두면 만들지 않는다')
        await p.evaluate('window.NOPICK=0');await p.click('#dsave');await p.click('#dirgo');await p.wait_for_function("w=>document.getElementById('msg').textContent.includes(w)",arg=ok);eq(await p.evaluate(LS),{'문서/moa/글.md':'첫째'})
        await p.click('#dsave');await p.wait_for_function("w=>document.getElementById('msg').textContent.includes(w)",arg=dup);eq(await p.evaluate(LS),{'문서/moa/글.md':'첫째'},'같은 것은 다시 만들지 않는다')
        await a.open(p,('글.md','둘째'));await p.click('#dsave');await p.wait_for_function("document.getElementById('msg').textContent.includes('(2)')");eq(await p.evaluate(LS),{'문서/moa/글.md':'첫째','문서/moa/글 (2).md':'둘째'},'덮어쓰지 않는다');eq(await p.evaluate('PICK'),2,'위치는 한 번만 고른다')
        await p.reload();await p.wait_for_function('window.moaGuard');await a.open(p,('셋.md','셋째'));await p.evaluate("navigator.storage.getDirectory().then(r=>r.getDirectoryHandle('문서')).then(d=>d.removeEntry('moa',{recursive:true}))");await p.click('#dsave');await p.wait_for_function("w=>document.getElementById('msg').textContent.includes(w)",arg=ok);eq([await p.evaluate(LS),await p.evaluate('PICK')],[{'문서/moa/셋.md':'셋째'},0],'다시 열어도 기억하고 moa를 다시 만든다')
        await p.evaluate("navigator.storage.getDirectory().then(r=>r.removeEntry('문서',{recursive:true}))");await p.click('#dsave');await p.wait_for_selector('#dirdlg[open]');assert await p.inner_text('#dirmsg'),'위치가 없어진 까닭을 알린다';await p.click('#dirgo');await p.wait_for_timeout(500);eq(await p.evaluate(LS),{'문서/moa/셋.md':'셋째'})
        await p.click('#home');await p.click('#move');await p.wait_for_function("document.getElementById('dirnow').textContent.includes('moa')");eq(p.context.err,[])
@test
async def 폴더_저장에_실패하면_찌꺼기를_남기지_않고_알린다(a):
    p=await a.new(init=[PICKDIR]);await a.open(p,('글.md','첫째'));await p.evaluate("()=>{const W=FileSystemWritableFileStream.prototype.write;window.W=W;FileSystemWritableFileStream.prototype.write=async()=>{throw new DOMException('','QuotaExceededError')}}")
    await p.click('#dsave');await p.click('#dirgo');await p.wait_for_function("document.getElementById('msg').textContent.includes('공간이 모자라')");eq(await p.evaluate(LS),{});assert await p.is_enabled('#dsave')
    await p.evaluate("()=>{FileSystemWritableFileStream.prototype.write=function(b){return W.call(this,b.slice(0,3))}}");await p.click('#dsave');await p.wait_for_function("document.getElementById('msg').textContent.includes('끝까지 저장되지')");eq(p.context.err,[])
    # 고치던 내용은 저장한 것을 확인한 뒤에만 치운다
    await p.evaluate("()=>{FileSystemWritableFileStream.prototype.write=async()=>{throw new DOMException('','QuotaExceededError')}}");A=twin('가.hwpx','가 문서');await a.open(p,A);await fix(p,'가를 고침');await p.locator('#elist>p').first.click();await p.wait_for_timeout(1500);assert(await p.evaluate(DB,'draft')or{}).get('n'),'초안';await p.click('#esave');await p.wait_for_selector('#fdlg[open]');await p.click('#fdir');await p.wait_for_function("document.getElementById('fmsg').textContent.includes('공간이 모자라')");await p.wait_for_timeout(300);assert(await p.evaluate(DB,'draft')or{}).get('n'),'실패했는데 고친 내용을 지웠다'
    await p.evaluate("()=>{FileSystemWritableFileStream.prototype.write=W}");await p.click('#fdir');await p.wait_for_function("document.getElementById('fmsg').textContent.includes('moa 폴더에 저장했습니다')");await p.wait_for_timeout(300);assert not(await p.evaluate(DB,'draft')or{}).get('n'),'저장한 뒤에는 치운다';assert'문서/moa/가_수정.hwpx'in await p.evaluate(LS)
@test
async def 그림_묶음과_폴더에_쓸_수_없는_곳(a):
    p=await a.new(init=[PICKDIR]);await p.set_input_files('#file',[str(mk(f'{i}.png',png(60,80,(200,0,0),(0,0,200))))for i in(1,2,3)]);await p.wait_for_function('moa.state().pages===3');await p.click('#dsave');await p.click('#dirgo');await p.wait_for_function("document.getElementById('msg').textContent.includes('3개를 저장')");eq(sorted(x.split('/')[-1]for x in await p.evaluate(LS)),['1.png','2.png','3.png'])
    await p.click('#home');await sounds(p,'가','나');await p.click('#dsave');await p.wait_for_function("document.getElementById('msg').textContent.includes('가.wav')")
    p=await a.new(init=["delete window.showDirectoryPicker"]);await a.open(p,('글.md','첫째'));eq(await p.inner_text('#dsave'),'파일로 저장');await p.click('#dsave');await p.wait_for_selector('#fdlg[open]');assert not await p.locator('#fdir').count()
    async with p.expect_download()as d:await p.click('#fdown')
    eq((await d.value).suggested_filename,'글.md');eq(p.context.err,[])
# LZH: 옛 프로그램이 만든 견본은 저작권 때문에 넣지 않고 여기서 만든다. 견본으로 맞추어 본 결과는 개발기록에 있다
def crc16(b):
    c=0
    for x in b:
        c^=x
        for _ in range(8):c=c>>1^0xA001 if c&1 else c>>1
    return c
def lh5(b):  # 한 묶음짜리 -lh5-
    import heapq,collections
    T=[];i=0;last={}
    while i<len(b):
        k=b[i:i+3];j=last.get(k,-1);n=0
        if len(k)==3 and j>=0 and i-j<8192:
            while n<256 and i+n<len(b)and b[j+n]==b[i+n]:n+=1
        for q in range(i,i+max(n,1)):last[b[q:q+3]]=q
        if n>2:d=i-j-1;p=d.bit_length();T.append((n+253,p,d-(1<<p-1)if p>1 else 0,max(p-1,0)));i+=n
        else:T.append((b[i],None,0,0));i+=1
    def lengths(S):
        c=collections.Counter(S)
        if len(c)<2:return{next(iter(c),0):0}
        h=[(n,k,[k])for k,n in c.items()];heapq.heapify(h);L=dict.fromkeys(c,0)
        while len(h)>1:
            a,x,A=heapq.heappop(h);d,y,B=heapq.heappop(h)
            for k in A+B:L[k]+=1
            heapq.heappush(h,(a+d,min(x,y),A+B))
        assert max(L.values())<17;return L
    def code(L):
        o={};v=0;l0=0
        for l,k in sorted((l,k)for k,l in L.items()if l):v<<=l-l0;l0=l;o[k]=(v,l);v+=1
        return o or{next(iter(L)):(0,0)}
    out=[];w=lambda v,n:out.append(format(v,f'0{n}b')if n else'')
    C=lengths([t[0]for t in T]);P=lengths([t[1]for t in T if t[1]is not None]or[0]);w(len(T),16)
    def pt(L,nb,skip):
        if len(L)==1:w(0,nb);w(next(iter(L)),nb);return
        n=max(L)+1;w(n,nb);i=0
        while i<n:
            l=L.get(i,0);i+=1;w(l,3)if l<7 else(w(7,3),out.append('1'*(l-7)+'0'))
            if i==skip:
                z=0
                while z<3 and i<n and not L.get(i,0):z+=1;i+=1
                w(z,2)
    if len(C)==1:w(0,5);w(0,5);w(0,9);w(next(iter(C)),9)
    else:
        n=max(C)+1;R=[];i=0
        while i<n:
            if C.get(i,0):R.append((C[i]+2,0,0));i+=1;continue
            z=0
            while i<n and not C.get(i,0):z+=1;i+=1
            while z:
                if z>=20:q=min(z,531);R.append((2,q-20,9))
                elif z>=3:q=min(z,18);R.append((1,q-3,4))
                else:q=1;R.append((0,0,0))
                z-=q
        S=lengths([r[0]for r in R]);K=code(S);pt(S,5,3);w(n,9)
        for r in R:w(*K[r[0]]);w(r[1],r[2])
    pt(P,4,-1);A,B=code(C),code(P)
    for c,p,x,n in T:
        w(*A[c])
        if p is not None:w(*B[p]);w(x,n)
    s=''.join(out);s+='0'*(-len(s)%8);return bytes(int(s[i:i+8],2)for i in range(0,len(s),8))
def lzh(items,m='-lh5-',bad=False):  # 머리말 0단계(옛 도스)와 2단계를 번갈아 쓴다
    import struct
    o=b''
    for i,(n,b)in enumerate(items):
        d=b if m!='-lh5-'else lh5(b);c=crc16(b)^bad;n=n.encode('cp949')
        if i%2==0:h=m.encode()+struct.pack('<IIIBBB',len(d),len(b),0x21<<16,32,0,len(n))+n+struct.pack('<H',c);o+=bytes([len(h),sum(h)&255])+h+d
        else:
            f,_,g=n.rpartition(b'/');e=struct.pack('<HB',len(g)+3,1)+g+struct.pack('<HB',len(f)+4,2)+f+b'\xff'+b'\0\0';h=m.encode()+struct.pack('<IIIBBHB',len(d),len(b),946684800,32,2,c,77)+e;o+=struct.pack('<H',len(h)+2)+h+d
    return o+b'\0'
@test
async def LZH에서_문서를_골라_연다(a):
    I=[('자료/첫째 글.txt',('하나다. '*900+'\n\n둘이다.\n').encode()),('자료/둘째.md',MD.encode()),('자료/셋째.hwpx',(F/'a.hwpx').read_bytes()),('자료/외글자.txt',b'a'*5000)]
    for l,w in(('ko-KR','문서 4개'),('en-US','4 documents')):
        p=await a.new(l);await p.set_input_files('#file',str(mk('묶음.lzh',lzh(I))));await p.wait_for_selector('#zdlg[open]',timeout=10000);t=await p.inner_text('#zdlg');assert w in t and all(n.split('/')[1]in t for n,_ in I),t[:300]
        for n,k in(('첫째 글.txt','둘이다'),('둘째.md','돈오(頓悟)'),('셋째.hwpx','한글 시험'),('외글자.txt','aaaa')):
            await p.locator('#zlst button',has_text=n).click();await p.wait_for_function('n=>moa.state().key&&moa.state().name===n',arg=n,timeout=20000);await p.wait_for_timeout(300);assert k in await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join(' '))"),n;await p.evaluate("document.getElementById('zbtn').click()");await p.wait_for_selector('#zdlg[open]')
        eq(p.context.err,[])
    p=await a.new()
    for n,b,w in(('옛.lzh',lzh(I[:1],'-lh1-'),'옛 방식'),('상함.lzh',lzh(I[:1],bad=True),'손상'),('잘림.lzh',lzh(I[:1])[:80],'손상')):
        await p.goto(U);await p.wait_for_function('window.moaGuard&&window.moaPair');await p.set_input_files('#file',str(mk(n,b)));await p.wait_for_timeout(900)
        if await p.locator('#zlst button').count():await p.locator('#zlst button').first.click();await p.wait_for_timeout(700)
        assert w in await p.inner_text('body'),n;eq(await p.evaluate('moa.state().key'),'',n)
    await p.goto(U);await p.wait_for_function('window.moaGuard&&window.moaPair');await p.set_input_files('#file',str(mk('그림.lha',lzh([(f'책/{i}.png',png(60+i,80))for i in(10,2,1)],'-lh0-'))));await p.wait_for_function('moa.state().pages===3',timeout=15000)
    await p.goto(U);await p.wait_for_function('window.moaGuard&&window.moaPair');await p.set_input_files('#file',str(mk('겹.zip',oldzip([('안/묶음.lzh',lzh(I)),('글.txt',b'x')]))));await p.wait_for_selector('#zdlg[open]');await p.locator('#zlst button',has_text='묶음.lzh').click();await p.wait_for_function("document.getElementById('zlst').textContent.includes('첫째 글.txt')",timeout=10000);eq(p.context.err,[])
def mhtml(parts):  # (형식, 주소, 번호, 내용)
    import base64,quopri
    o='From: <Saved by Blink>\r\nSnapshot-Content-Location: https://a.test/p\r\nSubject: =?utf-8?Q?=EB=AA=A8?=\r\nMIME-Version: 1.0\r\nContent-Type: multipart/related;\r\n\ttype="text/html";\r\n\tboundary="----Multi--ab"\r\n\r\n'
    for ty,u,i,b in parts:
        t=ty.startswith('text');o+=f'\r\n------Multi--ab\r\nContent-Type: {ty}\r\n'+(f'Content-ID: <{i}>\r\n'if i else'')+f'Content-Transfer-Encoding: {"quoted-printable"if t else"base64"}\r\nContent-Location: {u}\r\n\r\n'+(quopri.encodestring(b.encode()).decode().replace('\n','\r\n')if t else base64.encodebytes(b).decode().replace('\n','\r\n'))
    return(o+'\r\n------Multi--ab--\r\n').encode()
@test
async def 저장된_웹_페이지를_연다(a):
    IN='<!doctype html><html><head><meta charset="utf-8"><title>안</title><link rel="stylesheet" href="https://b.test/s.css"></head><body><h1>돈오(頓悟)와 점수</h1>'+'<p>본문 문단이다. 길게 이어진다.</p>'*8+'<img src="https://b.test/i.png"><img src="https://evil.test/x.png"><p class="bg">끝</p><script>top.PWN=1</script><img src=x onerror="top.PWN=2"></body></html>'
    P=[('text/html','https://a.test/p','f0@m','<!doctype html><html><head><style>body{overflow:hidden;height:1px}</style></head><body><header>바깥 단추</header><div><template shadowmode="open"><iframe src="cid:f1@m"></iframe></template></div></body></html>'),('text/html','https://b.test/','f1@m',IN),('text/css','https://b.test/s.css','','h1{color:rgb(1,2,3)}.bg{background-image:url("i.png")}'),('image/png','https://b.test/i.png','',png(40,30))]
    ST="[moa.state().kind,document.querySelectorAll('#pages img').length,[...document.querySelectorAll('#pages img')].filter(i=>i.naturalWidth===40).length,getComputedStyle(document.querySelector('#pages h1')).color,getComputedStyle(document.querySelector('#pages .ep_bg')).backgroundImage.startsWith('url(\"blob:'),window.PWN??0]"
    for l in('ko-KR','en-US'):
        for n in('설명서.mht','설명서'):
            p=await a.new(l);rq=[];p.on('request',lambda r:rq.append(r.url)if'.test'in r.url else None);await a.open(p,(n,mhtml(P)));t=await p.evaluate("moa.all().then(l=>l.map(x=>x.t).join(' '))");assert'돈오(頓悟)와 점수'in t and'본문 문단이다'in t and'바깥 단추'not in t and'Content-Type'not in t,t[:200];eq(await p.evaluate(ST),['epub',1,1,'rgb(1, 2, 3)',True,0]);eq(rq,[],'밖에서 받지 않는다');eq(p.context.err,[])
    await p.click('#dkeep');await p.wait_for_function('moaShelf.docs.length===1');await p.click('#home');await p.locator('#dlist .dgo').click();await p.wait_for_function("moa.state().kind==='epub'");await p.wait_for_timeout(300);eq((await p.evaluate(ST))[2],1)
    p=await a.new();await a.open(p,('한 장.mhtml',mhtml([('text/html','https://a.test/p','','<h1>제목</h1><p>틀이 없는 페이지</p><a href="https://a.test/p#x">자리</a>')])));assert'틀이 없는 페이지'in await p.inner_text('#pages')
    await p.goto(U);await p.wait_for_function('window.moaGuard');await p.set_input_files('#file',str(mk('빈.mht',mhtml([('image/png','https://b.test/i.png','',png(4,4))]))));await p.wait_for_function("document.getElementById('msg').textContent.includes('MHT')");eq(p.context.err,[])
# 한컴이 공개 문서에서 화면, 설명서, 도움말, 소스에 모두 적으라고 정한 문장. 한 글자도 바꾸지 않는다
HANCOM='본 제품은 한글과컴퓨터의 \u1112\u119e\u11ab글 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다.'
@test
async def 고지와_라이선스와_접속_기록을_알린다(a):
    rd=lambda f:(ROOT/f).read_text(encoding='utf-8');M={f:json.loads(rd('lib/'+f))['md']for f in('manual.json','manual-en.json')}
    for f in['index.html','wide.html','parser.js']+([]if ED else['rec.html','guide.html','README.md','README.en.md']):assert HANCOM in rd(f),f+'에 한컴 고지 문장이 없다'
    for f,t in M.items():
        for x in(HANCOM,'libheif','libde265','LGPL-3.0','LGPL-2.1','Google Fonts','jsDelivr'):assert x in t,f'{f}에 "{x}"가 없다'
    L=rd('lib/LICENSE.txt')
    for x in('heic2any 0.0.4','Copyright (c) 2020 Alex Corvi','Yahoo Inc.','https://github.com/strukturag/libheif','https://github.com/strukturag/libde265','GNU LESSER GENERAL PUBLIC LICENSE\n                       Version 3','GNU GENERAL PUBLIC LICENSE\n                       Version 3','Version 2.1, February 1999'):assert x in L,'LICENSE.txt에 없다: '+x
    # 코드가 부르는 바깥 주소는 모두 안내에 이름이 있어야 한다. 새 주소를 더하면 여기서 걸린다
    import re as r_;WHO={'cdn.jsdelivr.net':'jsDelivr','fonts.googleapis.com':'Google','fonts.gstatic.com':'Google','huggingface.co':'Hugging Face'}
    host=set();OWN={'tvam260-maker.github.io','moareads.com','claude.ai','www.w3.org','www.idpf.org','www.daisy.org','purl.org','purl.oclc.org','schemas.openxmlformats.org','schemas.microsoft.com','www.hancom.co.kr','github.com'}
    for f in[*ROOT.glob('*.js'),*ROOT.glob('*.html'),*(ROOT/'en').glob('*.js')]:host|=set(r_.findall(r"https?://([a-z0-9.-]+\.[a-z]{2,})",f.read_text(encoding='utf-8')))
    new=host-set(WHO)-OWN;assert not new,f'안내에 없는 바깥 주소: {new}'
    for loc in('ko-KR','en-US'):
        p=await a.new(loc);await p.click('#about');t=await p.inner_text('#adlg');assert HANCOM in t,loc
        w=('Planned and developed by Jeidong Ryu (류제동)','Formerly MoaKit')if loc=='en-US'else('기획·개발: 류제동(Jeidong Ryu)','옛 이름은 모아킷');m=await p.inner_text('#maker');assert all(x in m for x in w),loc+' 만든 이 '+m;assert(('Contact: 'if loc=='en-US'else'문의: ')+'moareads.help@gmail.com')in m,loc+' 문의 '+m;h=await p.inner_text('#empty');assert '류제동'not in h and'Jeidong'not in h,loc+' 첫 화면에 성함이 있다'
        for x in['Google','jsDelivr']+(['Claude'if loc=='en-US'else'클로드']if ED else['GitHub','Hugging Face']):assert x in t,f'{loc} 접속 안내에 {x}가 없다'
        assert('접속 기록'in t)or('access records'in t),loc
        if ED:assert'Hugging Face'not in t and'GitHub'not in t,loc+' 이 판이 쓰지 않는 곳을 적었다'
@test
async def 처음_화면에서_유의사항을_알린다(a):
    for l,(keep,voice,priv,wrong)in{'ko-KR':('사이트 데이터를 지우거나','인터넷 음성','비공개 문서는 보내지 마십시오','AI의 답은 틀릴 수 있습니다'),'en-US':('clear site data','online voice','private documents','can be wrong')}.items():
        p=await a.new(l);h=await p.evaluate("[...document.querySelectorAll('#empty>p')].filter(x=>x.offsetParent).map(x=>x.innerText).join('\\n')");assert('원본은 따로'in h or'keep your originals'in h)and HANCOM in h,l+' 첫 화면 '+h;assert ED or await p.evaluate('main.scrollHeight<=main.clientHeight'),l+' 첫 화면이 한 화면에 들어가지 않는다';await p.click('#about');await p.wait_for_selector('#adlg[open]');t=await p.inner_text('#adlg');await p.click('#adx');assert keep in t,l+' 자료 유실';assert voice in t,l+' 음성 전송'
        eq(('자기 계정으로 복제해야'in t)or('copy MoaReads to their own account'in t),bool(ED),l+' 링크로 받은 사람의 내보내기')
        if l=='en-US':import re as r_;assert not r_.search('보관한|인터넷 음성|클로드 음성',t),'번역 빠짐'
        if ED=='ask':
            await a.open(p,('q.md',MD));await p.click('#askb');await p.wait_for_timeout(400);x=p.locator('#askw');assert await x.is_visible();t=await x.inner_text();assert priv in t and wrong in t,l+' 묻기 '+t
            eq(await p.evaluate("(()=>{const r=document.getElementById('askgo').getBoundingClientRect();return r.bottom<=innerHeight&&r.right<=innerWidth})()"),True,'보내기 단추가 화면 안')
@test
async def 링크로_여는_판의_사용법이_복제를_알린다(a):
    if ED not in('kit','ask'):return'건너뜀: 클로드에서 여는 판에만 있다'
    for f,(allow,first)in{'manual.json':('본인의 클로드 계정으로 복제해 직접 쓰는 것은 괜찮습니다','자료를 쌓기 전에 먼저 복제하십시오'),'manual-en.json':('duplicate this app to your own Claude account','make your copy before you start keeping files')}.items():
        t=json.loads((ROOT/'lib'/f).read_text(encoding='utf-8'))['md'];eq([t.count(allow)==1,first in t],[True,True],f)
    # 안내 창에 판 번호가 나오고, 복제한 판은 저절로 바뀌지 않는다고 알린다
    n=re.search(r"BUILT='([^']*)'",(R/'upd.js').read_text(encoding='utf-8'))[1]
    for loc,w in(('ko-KR','복제한 판은 저절로 바뀌지 않습니다'),('en-US','does not update by itself')):
        p=await a.new(loc);await p.click('#about');t=await p.inner_text('#adlg');eq([n in t,w in t,await p.get_attribute('#verline a','href')],[True,True,'https://claude.ai/artifact/'+('RM8PzrdcRXHKSbzr161j8i'if ED=='ask'else'9JucGW4vRUNTVwRHWc7ZdH')],loc);assert n in await p.inner_text('#stage');eq(p.context.err,[])
@test
async def 사용법이_그림_설명서를_연다(a):
    if ED:return'건너뜀: 공개판에만 있다'
    R_="document.getElementById('updv')";p=await a.new();await p.wait_for_function(R_);await p.click('#help');await p.wait_for_url('**/guide.html');await p.wait_for_load_state()
    r=await p.evaluate("""async()=>{const im=[...document.images],bad=[];for(const i of im){i.loading='eager';try{await i.decode()}catch{bad.push(i.src)}if(i.src.includes('guide/')&&Math.abs(i.naturalWidth/i.naturalHeight-i.width/i.height)>.02)bad.push('비율 '+i.src)}
      return[im.length>40,bad,[...document.querySelectorAll('a[href^="#"]')].filter(x=>!document.getElementById(x.hash.slice(1))).map(x=>x.hash),document.documentElement.scrollWidth<=innerWidth]}""");eq(r,[True,[],[],True])
    eq(await p.evaluate("(()=>{const c=document.body.cloneNode(true);c.querySelectorAll('code,script,style').forEach(x=>x.remove());return[/[`*]|\\[\\[/.test(c.textContent),[...document.querySelectorAll('code')].some(x=>!x.textContent||x.children.length)]})()"),[False,False],'꾸밈 기호가 글에 남았다')
    await p.click('#bar a:has-text("글 설명서")');await p.wait_for_function("window.moa&&moa.state().key",timeout=20000);eq(await p.evaluate('[moa.state().name,location.search]'),['사용법.md','']);await p.wait_for_function(R_);await p.click('#home');await p.click('#help');await p.wait_for_url('**/guide.html');await p.click('#bar a >> nth=0');await p.wait_for_function('window.moaGuard');assert await p.is_visible('#empty');eq(p.context.err,[])
    p=await a.new(sw='allow');await p.wait_for_function('navigator.serviceWorker.controller',timeout=60000);await p.goto(U+'guide.html');eq(await p.title(),'모아글방 그림 설명서');N=await p.evaluate("[...document.images].map(i=>i.src)")
    for _ in range(60):
        if await p.evaluate("async l=>{const c=await caches.open('later');for(const u of l)if(u.includes('guide/')&&!await c.match(u))return false;return true}",N):break
        await p.wait_for_timeout(300)
    else:raise AssertionError('그림을 보관하지 않았다')
    await p.context.set_offline(True);await p.reload();eq(await p.title(),'모아글방 그림 설명서');eq(await p.evaluate("async l=>{for(const u of l)if(!(await fetch(u)).ok)return u;return''}",N),'','인터넷 없이')
@test
async def 압축하지_않은_묶음을_PDF로_보지_않는다(a):
    # 압축하지 않고 묶으면 첫 파일의 "%PDF-"가 앞쪽에 그대로 보인다
    I=[('보고서.pdf',(F/'long.pdf').read_bytes()),('기록.md',MD.encode())]
    for l in('ko-KR','en-US'):
        for n,b in(('묶음.zip',oldzip(I)),('묶음.lzh',lzh(I,'-lh0-'))):
            p=await a.new(l);f=mk(n,b);await p.set_input_files('#file',str(f));await p.wait_for_selector('#zdlg[open]',timeout=10000);t=await p.inner_text('#zdlg');assert'보고서.pdf'in t and'기록.md'in t,(l,n,t[:200])
            await p.locator('#zlst button',has_text='보고서.pdf').click();await p.wait_for_function("moa.state().name==='보고서.pdf'",timeout=20000);eq(await p.evaluate('moa.state().kind'),'pdf');eq(p.context.err,[])
        p=await a.new(l);await a.open(p,F/'long.pdf');await p.evaluate("document.getElementById('djoin').click()");await p.set_input_files('#jfile',str(mk('묶음.zip',oldzip(I))));await p.wait_for_timeout(700);eq(await p.locator('#jlist li').count(),1,l+' 묶음을 PDF로 알고 합칠 목록에 넣었다')
    # 앞에 군더더기가 붙은 PDF는 그대로 열린다
    p=await a.new();await a.open(p,('앞글.pdf',b'\n\n'+(F/'long.pdf').read_bytes()));eq(await p.evaluate('moa.state().kind'),'pdf');eq(p.context.err,[])
async def main():
    want=[x for x in sys.argv[1:]if x!='--판'];fail=0
    async with async_playwright()as pw:
        for f in ALL:
            if want and not any(w in f.__name__ for w in want):continue
            for go in(1,2): # 느린 기계에서 어쩌다 늦는 것과 진짜 하자를 가르려고 한 번 더 해 본다
                b=await pw.chromium.launch();a=App(b)
                try:r=await asyncio.wait_for(f(a),150);print('○',f.__name__,r or'','(두 번째에 통과)'if go==2 else'',flush=True);break
                except Exception as e:
                    m=str(e).split('\n')[0][:300]or type(e).__name__;tb=traceback.extract_tb(e.__traceback__);ln=[x.lineno for x in tb if x.filename.endswith('run.py')];
                    if go==2:fail+=1;print('✗',f.__name__,m,'줄',ln[-1:],flush=True)
                finally:
                    try:await b.close()
                    except Exception:pass
    print(f'실패 {fail}개'if fail else'모두 통과');sys.exit(bool(fail))
asyncio.run(main())
