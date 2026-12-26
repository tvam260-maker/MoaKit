"""되돌리기 시험: 앞의 판을 쓰던 사람이 새 판을 받고, 다시 앞의 판으로 되돌아가도 앱이 바뀌고 자료가 남는지 본다.
python3 tests/back.py 앞의판 [새판]      예: python3 tests/back.py v2026-12-26.3"""
import sys,asyncio,subprocess,pathlib,tempfile,shutil,http.server,threading,functools,json
from playwright.async_api import async_playwright
R=pathlib.Path(__file__).resolve().parent.parent;T=pathlib.Path(tempfile.mkdtemp());LIVE=T/'live'
def put(rev):
    N=T/'next';shutil.rmtree(N,ignore_errors=True);N.mkdir();a=subprocess.run(['git','archive',rev],cwd=R,capture_output=True,check=True).stdout;subprocess.run(['tar','x','-C',str(N)],input=a,check=True)
    shutil.rmtree(LIVE,ignore_errors=True);N.rename(LIVE)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a):super().__init__(*a,directory=str(LIVE))
    def log_message(s,*a):pass
    def send_head(s):
        # 파일이 갖고 있는 옛 날짜로 견주면 되돌린 파일을 '바뀌지 않음'으로 답한다. 실제 서버에서는 올린 때가 날짜가 되므로 여기서는 늘 새로 보낸다
        del s.headers['If-Modified-Since'];return super().send_head()
    def end_headers(s):s.send_header('Cache-Control','no-cache');super().end_headers()
sv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=sv.serve_forever,daemon=True).start();U=f'http://localhost:{sv.server_port}/'
ver=lambda p:p.evaluate("caches.keys().then(k=>k.filter(x=>x.startsWith('app-')).join())")
LOOK="""(async()=>{const n=await new Promise(k=>{const r=indexedDB.open('moa-pair');r.onsuccess=()=>{const d=r.result;if(!d.objectStoreNames.contains('kv'))return k(0);const q=d.transaction('kv').objectStore('kv').getAllKeys();q.onsuccess=()=>{d.close();k(q.result.filter(x=>String(x).startsWith('p:')).length)}}});
return[moaShelf.docs.map(d=>d.name),JSON.parse(localStorage.getItem('mark:시험')||'[]').length,n]})()"""
async def move(p,to):
    put(to);old=await ver(p);await p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())")
    for _ in range(300):
        await p.wait_for_timeout(200)
        v=await ver(p)
        if v and v!=old and','not in v:break
    else:raise SystemExit(f'✗ {to}로 바뀌지 않았습니다')
    await p.reload();await p.wait_for_function('window.moaShelf&&window.moaPair');await p.wait_for_timeout(700);b=await p.evaluate("document.getElementById('updv')?.textContent");print(f'  {to}: {v} · {b[:20]}')
    if'const LIB='in(LIVE/'sw.js').read_text():  # 처음 쓸 때 받는 파일도 그 판의 것이 나온다(한자 찾기 표로 본다)
        assert await p.evaluate("fetch('lib/hanzi.json').then(r=>r.text())")==(LIVE/'lib/hanzi.json').read_text(),f'{to}: 한자 찾기 표가 이 판의 것이 아닙니다'
async def main():
    old=sys.argv[1];new=sys.argv[2]if len(sys.argv)>2 else'HEAD'
    async with async_playwright()as pw:
        b=await pw.chromium.launch();c=await b.new_context(locale='ko-KR');p=await c.new_page();err=[];p.on('pageerror',lambda e:err.append(str(e)));put(old);await p.goto(U);await p.wait_for_function('navigator.serviceWorker.controller',timeout=60000);print('  처음',old,await ver(p));await p.reload();await p.evaluate("fetch('lib/hanzi.json').then(r=>r.text())")
        async def keep(n):
            f=T/n;f.write_text('# '+n+'\n\n보관할 글이다.');await p.set_input_files('#file',str(f));await p.wait_for_function('n=>moa.state().name===n',arg=n);await p.wait_for_timeout(300);await p.click('#dkeep');await p.wait_for_function('n=>moaShelf.docs.some(d=>d.name===n)',arg=n)
        await keep('옛판에서.md');await p.evaluate("localStorage.setItem('mark:시험',JSON.stringify([{n:1,q:'가',memo:'나'}]))");await p.reload();await p.wait_for_function('window.moaShelf&&window.moaPair')
        await move(p,new);await keep('새판에서.md');await p.reload();await p.wait_for_function('window.moaPair')
        await p.click('#pairb');f=None
        for _ in range(100):
            f=next((x for x in p.frames if'pair.html'in x.url),None)
            if f and await f.evaluate('!!window.pairApi'):break
            await p.wait_for_timeout(100)
        for i,t in(('#fsrc','One day.\n\nTwo days.\n'),('#ftr','하루.\n\n이틀.\n')):x=T/(i[1:]+'.md');x.write_text(t);await f.set_input_files(i,str(x))
        await f.click('#start');await f.wait_for_selector('.row');await p.wait_for_timeout(700)
        await p.reload();await p.wait_for_function('window.moaShelf&&window.moaPair');await p.wait_for_timeout(500);full=await p.evaluate(LOOK);print('  새 판에서의 자료',json.dumps(full,ensure_ascii=False))
        await move(p,old);got=await p.evaluate(LOOK);assert got==full,(full,got);print('  되돌린 뒤의 자료도 같습니다')
        await p.get_by_role('button',name='새판에서.md').first.click();await p.wait_for_function("moa.state().name==='새판에서.md'",timeout=15000);print('  새 판에서 보관한 문서가 옛 판에서 열립니다')
        await move(p,new);assert await p.evaluate(LOOK)==full;print('  다시 새 판으로 가도 자료가 같습니다');assert not err,err;await b.close()
    print('통과')
asyncio.run(main())
