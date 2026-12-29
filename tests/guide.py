"""그림 설명서(guide.html)의 화면을 실제 앱에서 찍는다. 화면이 바뀌면 다시 돌린다. 준비: playwright, Pillow, ffmpeg, openpyxl
python3 tests/guide.py          모두 찍어 lib/guide/에 둔다
python3 tests/guide.py 표시 보기   이름에 그 말이 든 장면만
글자 추출(ocr-*)과 텍스트 찍기의 결과(shot-*)는 글자 인식 부품을 인터넷에서 받아야 나오므로 여기서 찍지 않는다. 화면이 바뀌면 손으로 다시 찍는다"""
import asyncio,io,re,sys,json,zipfile,pathlib,tempfile,threading,subprocess,functools,http.server
from playwright.async_api import async_playwright
from PIL import Image
R=pathlib.Path(__file__).resolve().parent.parent;OUT=R/'lib/guide';T=pathlib.Path(tempfile.mkdtemp());SC=[]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
SV=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(R)));threading.Thread(target=SV.serve_forever,daemon=True).start();U=f'http://localhost:{SV.server_port}/'
def scene(f):SC.append(f);return f

# ---- 예시 자료
BOOK=[('오래 읽는 사람의 습관','책을 오래 두고 읽는 법',['책은 한 번 읽고 덮는 물건이 아니다. 같은 책을 십 년 뒤에 다시 읽으면 전에는 지나친 문장 앞에서 걸음을 멈추게 된다. 책이 바뀐 것이 아니라 읽는 사람이 바뀐 것이다.','다시 읽을 책을 고르는 데에는 정해진 기준이 없다. 다만 덮고 난 뒤에도 질문이 남는 책이라면 곁에 둘 만하다. 답을 준 책은 잊히지만 질문을 준 책은 오래 남는다.','밑줄은 아껴서 긋는다. 모든 문장에 밑줄을 그으면 아무 데도 긋지 않은 것과 같다. 한 쪽에 한 곳이면 넉넉하다.']),
 ('','메모하는 자리',['메모는 책의 여백에 적는 것이 가장 좋다. 따로 공책을 마련하면 문장과 생각이 떨어져 나중에 서로를 찾지 못한다.','여백이 좁으면 낱말 하나만 적는다. 다시 읽을 때 그 낱말이 생각을 불러낸다. 날짜를 함께 적어 두면 언제의 생각인지도 알 수 있다.']),
 ('','소리 내어 읽기',['어려운 문장은 소리 내어 읽는다. 눈으로는 미끄러지던 문장이 입에서는 걸린다. 걸리는 곳이 바로 이해하지 못한 곳이다.','함께 읽는 자리에서는 한 사람씩 돌아가며 읽는다. 같은 문장도 읽는 사람에 따라 쉬는 자리가 다르다.']),
 ('','책을 떠나보내는 일',['더 읽지 않을 책은 다른 사람에게 준다. 책장이 비어야 새 질문이 들어온다.'])]
EN=['On Returning to a Book','A book is not something we read once and close. When we return to the same book after ten years, we stop before sentences we once passed by. It is not the book that has changed but the reader.','There is no fixed rule for choosing a book to read again. But if a question remains after you have closed it, the book is worth keeping at hand.','We underline sparingly. To underline every sentence is the same as underlining none.']
KO=['책을 다시 찾는 일','책은 한 번 읽고 덮는 물건이 아니다. 십 년 뒤에 같은 책을 다시 읽으면 전에 지나친 문장 앞에서 멈추게 된다. 바뀐 것은 책이 아니라 독자이다.','다시 읽을 책을 고르는 데에는 정해진 규칙이 없다. 그러나 책을 덮은 뒤에도 질문이 남는다면 곁에 둘 만하다.','밑줄은 아껴서 긋는다. 모든 문장에 밑줄을 그으면 아무 데도 긋지 않은 것과 같다.']
CUES=['오늘은 다시 읽을 책을 고르는 법을 이야기하겠습니다.','많은 분이 기준을 물어보시는데 정답은 없습니다.','덮고 난 뒤에도 질문이 남는 책이 있습니다.','그런 책은 십 년 뒤에 다시 읽어도 새롭습니다.','답을 준 책은 잊히지만 질문을 준 책은 오래 남습니다.','그러니 책장을 정리할 때 이렇게 물어보세요.','이 책은 나에게 어떤 질문을 남겼는가.']
srt=lambda L,s=8:'\n'.join(f'{i+1}\n00:00:{i*s:02d},000 --> 00:00:{i*s+s-1:02d},500\n{t}\n'for i,t in enumerate(L))
def hwpx(P):
    z=zipfile.ZipFile(R/'tests/files/a.hwpx');b=io.BytesIO();s=z.read('Contents/section0.xml').decode();a,rest=s.split('<hp:t>한글 시험 문서</hp:t>');p='<hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="0"><hp:run charPrIDRef="%d"><hp:t>%s</hp:t></hp:run></hp:p>'
    s=a.replace('width="59528" height="84188"','width="42000" height="59500"')+f'<hp:t>{P[0]}</hp:t></hp:run></hp:p>'+''.join(p%(0,x)for x in P[1:])+'</hs:sec>'
    h=z.read('Contents/header.xml').decode().replace('height="1000"','height="1300"')
    with zipfile.ZipFile(b,'w')as o:
        for n in z.namelist():o.writestr(n,s if'section0'in n else h if'header'in n else z.read(n))
    return b.getvalue()
def put(n,b):
    f=T/n;f.parent.mkdir(exist_ok=True,parents=True);f.write_bytes(b if isinstance(b,bytes)else b.encode());return str(f)
SVG='''<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#86b6d6"/><stop offset="1" stop-color="#dfe6d8"/></linearGradient></defs><rect width="1280" height="720" fill="url(#g)"/><circle cx="960" cy="190" r="62" fill="#fdf1d3"/><path d="M0 430 180 270 350 390 560 210 800 430 1000 300 1280 440V720H0Z" fill="#588583"/><path d="M0 520 240 400 480 500 700 410 1010 520 1280 430V720H0Z" fill="#2e5b59"/><path d="M480 520 520 470H740L780 520Z" fill="#2a2a30"/><path d="M510 520H750V610H510Z" fill="#c9a36c"/><path d="M590 520V610M670 520V610" stroke="#5a3f22" stroke-width="10"/><path d="M0 610H1280V720H0Z" fill="#23423f"/></svg>'''
async def samples(b):
    p=await b.new_page(viewport={'width':1280,'height':720});await p.set_content('<style>body{margin:0}</style>'+SVG);png=await p.screenshot();S={}
    im=Image.open(io.BytesIO(png)).convert('RGB');o=io.BytesIO();im.save(o,'JPEG');S['jpg']=put('초당 가는 길.jpg',o.getvalue());pic=put('bg.png',png)
    css='<style>@page{size:112mm 158mm;margin:15mm 13mm}body{font:10.5pt/1.75 "Noto Serif CJK KR";word-break:keep-all}section{break-after:page}section:last-child{break-after:auto}h1{font-size:18pt;margin:0 0 6mm}h2{font-size:12.5pt}</style>'
    await p.set_content(css+''.join(f'<section>{f"<h1>{t}</h1>"if t else""}<h2>{i+1}. {h}</h2>'+''.join(f'<p>{x}</p>'for x in P)+'</section>'for i,(t,h,P)in enumerate(BOOK)));S['pdf']=put('오래 읽는 사람의 습관.pdf',await p.pdf(prefer_css_page_size=True))
    await p.set_content(css.replace('112mm 158mm','224mm 158mm')+'<style>section{display:grid;grid-template-columns:1fr 1fr;gap:26mm}</style>'+''.join('<section>'+''.join(f'<div><h2>{h}</h2>'+''.join(f'<p>{x}</p>'for x in P)+'</div>'for _,h,P in BOOK[i:i+2])+'</section>'for i in(0,2)));S['two']=put('두 면이 한 쪽인 책.pdf',await p.pdf(prefer_css_page_size=True))
    await p.close()
    S['hwpx']=put('봄 답사 안내문.hwpx',hwpx(['봄 답사 안내문','올봄 답사는 강진과 해남으로 간다. 첫날은 만덕산 아래의 다산초당을 보고 산길을 걸어 백련사로 넘어간다.','신청은 3월 20일까지 받는다. 이름과 연락처를 적어 총무에게 보낸다.','물 한 병과 간단한 간식, 비옷을 챙긴다. 점심은 백련사 아래 식당에서 함께 먹는다.','길이 험하지는 않으나 비가 온 뒤에는 미끄러우므로 바닥이 단단한 신발을 신는다.']))
    S['md']=put('독서 모임 기록.md','# 독서 모임 기록\n\n여백에 적은 메모를 돌아가며 읽었다.\n\n다음 모임은 둘째 토요일이다.\n')
    S['en']=put('On Returning to a Book.md','# '+'\n\n'.join(EN));S['ko']=put('책을 다시 찾는 일.md','# '+'\n\n'.join(KO))
    for i,n in enumerate(('1강 책을 고르는 법','2강 밑줄과 메모','3강 소리 내어 읽기')):
        f=T/(n+'.mp3');subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i',f'sine=frequency={220+i*40}:duration={95-i*15}','-b:a','64k',str(f)],check=True);S[f'a{i}']=str(f)
    S['srt']=put('1강 책을 고르는 법.srt',srt(CUES))
    f=T/'답사 기록.mp4';subprocess.run(['ffmpeg','-loglevel','error','-loop','1','-i',pic,'-f','lavfi','-i','anullsrc','-t','60','-r','5','-vf','scale=960:540','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',str(f)],check=True);S['mp4']=str(f)
    S['vsrt']=put('답사 기록.srt',srt(['아침 일찍 만덕산 아래에 모였습니다.','다산초당으로 올라가는 길입니다.','여기서 백련사까지는 산길로 40분입니다.']))
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED)as z:
        for k in('pdf','hwpx','md'):z.write(S[k],pathlib.Path(S[k]).name)
        z.writestr('답사 메모.txt','비옷을 챙길 것.')
    S['zip']=put('답사 자료.zip',b.getvalue());return S

# ---- 찍기
VOICE="""(()=>{let q=null,t;const V=[{name:'한국어 여성',lang:'ko-KR',localService:true,default:true,voiceURI:'k'}],s={speaking:false,pending:false,getVoices:()=>V,speak(u){if(!u.volume)return;clearTimeout(t);q=u;s.speaking=true;setTimeout(()=>u.onstart&&u.onstart(),5);t=setTimeout(()=>{s.speaking=false;if(q===u){q=null;u.onend&&u.onend()}},window.MS||700)},cancel(){clearTimeout(t);s.speaking=false;const u=q;q=null;u&&u.onerror&&u.onerror({error:'canceled'})},addEventListener(){}};Object.defineProperty(window,'speechSynthesis',{value:s,configurable:true});window.SpeechSynthesisUtterance=class{constructor(t){this.text=t;this.volume=1;this.rate=1}}})()"""
PICK="window.showDirectoryPicker=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle('Documents',{create:true})"
DRAW="""L=>{document.getElementById('gm')?.remove();const o=document.createElement('div');o.id='gm';o.popover='manual';o.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none';
for(const[n,x,y,w,h]of L){const a=document.createElement('div');a.style.cssText=`position:absolute;box-sizing:border-box;left:${x-1}px;top:${y-1}px;width:${w+2}px;height:${h+2}px;border:2px solid #d9512c;border-radius:12px`;const b=document.createElement('div');b.textContent=n;b.style.cssText=`position:absolute;left:${Math.max(2,x-10)}px;top:${Math.max(2,y-12)}px;width:23px;height:23px;border-radius:50%;background:#e5502b;color:#fff;font:700 14px/23px 'Noto Sans CJK KR',sans-serif;text-align:center`;o.append(a,b)}
document.body.append(o);o.showPopover()}"""
class G:
    def __init__(s,b,S):s.b=b;s.S=S;s.ctx=None
    async def new(s,w=412,h=892,scale=2,init=(),store=False):
        if s.ctx:await s.ctx.close()
        s.w,s.h=w,h;s.ctx=await s.b.new_context(locale='ko-KR',viewport={'width':w,'height':h},device_scale_factor=scale,service_workers='block',has_touch=w<800,permissions=['clipboard-write','clipboard-read']);await s.ctx.route(lambda u:not u.startswith((U,'blob:','data:')),lambda r:r.abort())
        for i in init:await s.ctx.add_init_script(i)
        s.p=await s.ctx.new_page();s.err=[];s.p.on('pageerror',lambda e:s.err.append(str(e)));await s.p.goto(U);await s.p.wait_for_function('window.moaGuard&&window.moaPair');await s.p.wait_for_timeout(500);return s.p
    async def open(s,*k):
        await s.p.set_input_files('#file',[s.S[x]for x in k]);await s.p.wait_for_function('moa.state().key',timeout=20000);await s.p.wait_for_timeout(900)
    async def tap(s,q,f=None):  # 가로로 밀리는 도구 줄에서는 단추를 가운데로 옮겨 누른다
        l=(f or s.p).locator(q).first;await l.evaluate("e=>{e.scrollIntoView({inline:'center',block:'nearest'});e.click()}");await s.p.wait_for_timeout(450)
    async def shot(s,name,marks=(),clip=None,f=None,pad=0,top=0):
        await s.p.evaluate("document.getElementById('toast')&&(toast.hidden=true)");L=[]
        for n,q in marks:
            q=q if isinstance(q,(list,tuple))else[q];B=[await(x if not isinstance(x,str)else(f or s.p).locator(x).first).bounding_box()for x in q];assert all(B),(name,q,B)
            x,y=min(b['x']for b in B),min(b['y']for b in B);L.append([n,max(x,2),y,min(max(b['x']+b['width']for b in B),s.w-2)-max(x,2),max(b['y']+b['height']for b in B)-y])
        await s.p.evaluate(DRAW,L);b=await s.p.screenshot(clip={'x':0,'y':top,'width':s.w,'height':(clip or s.h)-top});await s.p.evaluate("document.getElementById('gm').remove()")
        OUT.mkdir(exist_ok=True);im=Image.open(io.BytesIO(b)).convert('RGB');im.save(OUT/(name+'.webp'),'WEBP',quality=74,method=6);assert not s.err,(name,s.err);print('○',name,im.size,flush=True)

# ---- 장면
@scene
async def 첫화면(g):
    p=await g.new();await p.evaluate("document.getElementById('install').hidden=false");await p.wait_for_timeout(200)
    b=lambda t:p.get_by_role('button',name=t,exact=True)
    await g.shot('home',[(1,'label.pick[for=file]:visible'),(2,'#install'),(3,'#newnote'),(4,b('텍스트 찍기')),(5,b('번역 대조')),(6,'label.fold:visible'),(7,'#help'),(8,'#move'),(9,'#about')])
    await g.shot('hero');await g.open('pdf');await g.shot('doc',[(1,'#home'),(2,'#full'),(3,'#bar label.pick'),(4,'#bar .row:has(#read)')],560)
@scene
async def 열기(g):
    p=await g.new(init=[PICK]);await g.open('pdf');await g.tap('#dkeep');await g.shot('keep-1',[(1,'#dkeep')],535)
    await g.open('hwpx');await g.tap('#dkeep');await g.open('md');await g.tap('#dkeep');await g.tap('#home')
    await p.evaluate("document.getElementById('dbox').scrollIntoView({block:'center'})");await p.wait_for_timeout(300);await g.shot('keep-2',[(1,'#sfq'),(2,'#dlist .dgo'),(3,'#dlist button:not(.dgo)')])
    await p.fill('#sfq','여백');await p.press('#sfq','Enter');await p.wait_for_timeout(2500);await p.evaluate("document.getElementById('sfq').scrollIntoView({block:'start'})");await g.shot('keep-3',[(1,'#sfq'),(2,'#sfr .dgo')],640)
    await g.new(init=[PICK]);await g.open('pdf');await g.tap('#dsave');await g.shot('moa-1',[(1,'#dirgo')])
    await g.tap('#dirgo');await g.p.wait_for_timeout(1200);await g.shot('moa-2',[(1,'#dsave')],535)
    await g.new();await g.p.set_input_files('#file',g.S['zip']);await g.p.wait_for_selector('#zdlg[open]',timeout=8000);await g.p.wait_for_timeout(500);await g.shot('zip',[(1,'#zlst button')])
@scene
async def 보기(g):
    p=await g.new();await g.open('pdf');await g.shot('view-1',[(1,'#page')],553);await g.tap('#read');await g.shot('view-2',[(1,'#read')],553)
    await g.tap('#page');await p.fill('#pg','3');await p.press('#pg','Enter');await p.wait_for_timeout(700);await p.evaluate("document.activeElement.blur();document.getElementById('out').scrollIntoView({inline:'center'})");await g.shot('view-3',[(1,'#pg'),(2,['#out','#in'])],553)
    await g.new();await g.open('two');await g.tap('#half');await g.p.wait_for_timeout(500);await g.shot('view-4',[(1,'#half'),(2,'#rtl')],553)
@scene
async def 찾기(g):
    p=await g.new();await g.open('pdf');await g.tap('#find');await p.fill('#q','문장');await p.wait_for_timeout(900);await g.shot('find-1',[(1,'#find'),(2,'#q'),(3,'#prev'),(4,'#next')],553)
    await g.tap('#find');await g.tap('#qcb');await p.wait_for_timeout(400);await p.fill('#qcq','이 글의 핵심을 세 문장으로 정리해 줘');await p.evaluate('document.activeElement.blur()');await g.shot('ask',[(1,'#qcs'),(2,'#qcq')])
    await g.new();await g.open('pdf');await g.tap('#info');await g.shot('info')
@scene
async def 표시(g):
    p=await g.new();await g.open('pdf');await g.tap('#read');await g.tap('#mark')
    async def rub(y,x2):
        await p.mouse.move(24,y);await p.mouse.down()
        for x in range(40,x2,20):await p.mouse.move(x,y)
        await p.mouse.up();await p.wait_for_timeout(300)
    b=await p.evaluate("[...document.querySelectorAll('#text p')].slice(0,9).map(e=>[e.textContent.slice(0,8),e.getBoundingClientRect().top])");ys=[y for t,y in b if t.startswith(('책은','다시'))]
    await rub(ys[0]+16,325);await rub(ys[1]+16+29,330);await g.shot('mark-1',[(1,'#mark'),(2,['#mprev','#mnext']),(3,'#mlist'),(4,'#mundo')],600)
    await p.mouse.click(120,ys[0]+16);await p.wait_for_timeout(500);await g.shot('mark-2',[(1,'#mpop')],892)
    await p.locator('#mpop').get_by_role('button',name='메모').click();await p.wait_for_timeout(300);await p.fill('#memot','다음 모임에서 이야기할 문장');await p.evaluate('document.activeElement.blur()');await g.shot('mark-3',[(1,'#memot')])
    await p.locator('#memod').get_by_role('button',name='저장').click();await p.wait_for_timeout(300);await g.tap('#mlist');await g.shot('mark-4',[(1,'#ml li'),(2,'#mcopy')])
@scene
async def 낭독(g):
    p=await g.new(init=[VOICE]);await g.open('pdf');await p.evaluate('window.MS=600');await g.tap('#alb');await p.wait_for_timeout(1000);await p.evaluate('window.MS=60000');await p.locator('#aldlg').get_by_role('button',name='알겠습니다').click();await p.wait_for_timeout(900);await g.shot('aloud-1',[(1,'#altx'),(2,'#alct')])
    await p.locator('#alhd').get_by_role('button',name='설정').click();await p.wait_for_timeout(500);await g.shot('aloud-2',[(1,'#alset')])
@scene
async def 고치기(g):
    p=await g.new();await g.open('hwpx');await g.tap('#edit');await p.wait_for_timeout(500);q=p.locator('#elist').get_by_text('신청은 3월').first;await g.shot('edit-1',[(1,'#eq'),(2,q)],600)
    await q.click();await p.wait_for_timeout(400);t=p.locator('#elist textarea').first;await t.fill('신청은 3월 25일까지 받는다. 이름과 연락처를 적어 총무에게 보낸다.');await g.shot('edit-2',[(1,t),(2,p.locator('#elist').get_by_role('button',name='완료'))],600)
    await p.locator('#elist').get_by_role('button',name='완료').click();await p.wait_for_timeout(300);await g.tap('#esave');await p.wait_for_timeout(700);await g.shot('edit-3',[(1,'#fname'),(2,'#fdown'),(3,'#fkeep')])
@scene
async def 새글(g):
    p=await g.new();await g.tap('#newnote');await p.fill('#enote','## 봄 답사를 다녀와서\n\n다산초당에서 백련사로 넘어가는 산길을 걸었다. **동백은 이미 졌지만** 길은 조용했다.\n\n- 다음에는 이른 봄에 올 것\n- 물을 더 챙길 것\n');await p.wait_for_timeout(900);await g.shot('write-1',[(1,'#etools'),(2,'#enote'),(3,'#esave')],600)
    await g.tap('#esave');await g.shot('write-2',[(1,'#fname'),(2,'#ftype'),(3,'#fdown')])
@scene
async def 형식(g):
    p=await g.new();await g.open('pdf');await p.evaluate("document.getElementById('dcut').scrollIntoView({inline:'center'})");await g.shot('conv-1',[(1,'#conv'),(2,'#dcut'),(3,'#djoin')],500)
    await g.tap('#dcut');await p.fill('#qpg','2-3');await p.evaluate('document.activeElement.blur()');await g.shot('conv-2',[(1,'#qpg'),(2,['label:has(#qin)','label:has(#qout)']),(3,'#qgo')])
@scene
async def 소리(g):
    p=await g.new();await g.open('a0','a1','a2');await g.shot('audio-1',[(1,'#plist'),(2,'#rate'),(3,'#aloop'),(4,'#abtn'),(5,'#adark')],700)
    await g.tap('#tbtn');await p.select_option('#tlang','ko');await p.evaluate("document.getElementById('tgpu').hidden=true");await g.shot('audio-2',[(1,'#tlang'),(2,'#tmodel'),(3,'#tprep:visible, #tgo:visible')])
    await g.new();await g.open('a0','srt');p=g.p
    await g.tap('#tbtn');await p.wait_for_timeout(300)
    if await p.is_visible('#tsee'):await g.tap('#tsee')
    await p.evaluate("()=>{const m=document.querySelector('audio');m.currentTime=26}");await p.wait_for_timeout(1500);await g.shot('audio-3',[(1,'#tprev'),(2,'#trep'),(3,'#tnext'),(4,'#flow .on, #flow [aria-current]'),(5,'#toff')])
@scene
async def 영상과사진(g):
    p=await g.new();await g.open('mp4','vsrt');await p.evaluate("()=>{const m=document.querySelector('video');m.currentTime=19}");await p.wait_for_timeout(1000)
    if await p.is_hidden('#sbar'):await g.tap('#sub')
    await p.evaluate("document.getElementById('msg').hidden=true");await p.wait_for_timeout(400);await g.shot('media-1',[(1,'#sub'),(2,'#slist'),(3,['#ssmall','#sbig']),(4,['#searly','#slate'])],760)
    await g.new();await g.open('jpg');await g.shot('media-2',[(1,'#rot')],640)
@scene
async def 대조(g):
    p=await g.new();await p.evaluate("document.getElementById('pairb').click()");f=None
    for _ in range(100):
        f=next((f for f in p.frames if'pair.html'in f.url),None)
        if f and await f.evaluate('!!window.pairApi'):break
        await p.wait_for_timeout(100)
    await f.set_input_files('#fsrc',g.S['en']);await f.set_input_files('#ftr',g.S['ko']);await p.wait_for_timeout(500);await f.evaluate("document.getElementById('start').scrollIntoView({block:'center'})");await p.wait_for_timeout(200);await g.shot('pair-1',[(1,'#nsrc'),(2,'#ntr'),(3,'#start')],f=f)
    await f.click('#start');await f.wait_for_selector('.row',timeout=20000);await p.wait_for_timeout(900)
    r=f.locator('.row').nth(1);await g.shot('pair-2',[(1,r),(2,r.locator('button').nth(0)),(3,r.locator('button').nth(1))],760,f=f)
    await r.locator('button').nth(0).click();await p.wait_for_timeout(500);await g.shot('pair-3',f=f)
@scene
async def 옮기기(g):
    p=await g.new();await g.open('pdf');await g.tap('#dkeep');await g.tap('#home');await g.tap('#move');await p.wait_for_timeout(500);await g.shot('move',[(1,'#vdt'),(2,'#vout'),(3,'#vin')])
@scene
async def 피씨(g):
    p=await g.new(1000,625,1.6);d=T/'답사 모임';d.mkdir(exist_ok=True)
    for k in('pdf','hwpx','md','zip','jpg','mp4','a0','a1','a2','two'):(d/pathlib.Path(g.S[k]).name).write_bytes(pathlib.Path(g.S[k]).read_bytes())
    await p.set_input_files('#sdir',str(d));await p.wait_for_timeout(900);await p.locator('#side').get_by_text('오래 읽는 사람의 습관.pdf').first.click();await p.wait_for_function('moa.state().key');await p.wait_for_timeout(1000);await p.evaluate("document.querySelectorAll('#side,#side *').forEach(e=>e.scrollTop=0)");await p.wait_for_timeout(200);await g.shot('pc',[(1,p.locator('#side').get_by_text('폴더 열기').first),(2,'#sideq'),(3,p.locator('#side').get_by_text('3강 소리 내어 읽기.mp3').first),(4,'#sideb')])

async def main():
    want=sys.argv[1:]
    async with async_playwright()as pw:
        b=await pw.chromium.launch();S=await samples(b);bad=0
        for f in SC:
            if want and not any(w in f.__name__ for w in want):continue
            g=G(b,S)
            try:await f(g)
            except Exception as e:bad=1;print('✗',f.__name__,str(e)[:500],flush=True)
        await b.close()
    sys.exit(bad)
asyncio.run(main())
