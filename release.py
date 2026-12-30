"""판에 이름표를 붙이고, 문제가 생기면 앞의 판으로 되돌린다. 저장소에 올리는 일(git push)은 하지 않고, 올릴 명령만 알려 준다.

python3 release.py 목록                지금까지의 판
python3 release.py 새판 "무엇을 바꿨나"    날짜를 적고 검사한 뒤 이름표를 붙인다
python3 release.py 되돌리기 [이름]        그 판의 앱으로 되돌린다(이름이 없으면 바로 앞의 판)
python3 release.py 꺼내기 이름 폴더        그 판의 문답판과 링크판을 폴더에 만든다(클로드에 올릴 것)

되돌리기는 지난 기록을 지우지 않는다. "예전 내용으로 바꾼 새 커밋"을 만들므로 언제든 다시 앞으로 갈 수 있다.
이용자의 자료(문서, 표시, 메모)는 브라우저에 있어 어느 쪽으로 바꾸어도 그대로 남는다. 다만 자료의 모양을 바꾸는 판을 낼 때는
예전 코드가 새 자료를 읽을 수 있는지 tests/back.py로 먼저 확인한다."""
import os,sys,re,subprocess,datetime,pathlib,shutil,tempfile
R=pathlib.Path(__file__).resolve().parent
KEEP=['release.py','AGENTS.md','CLAUDE.md','판기록.md','개발기록.md','tests/back.py','.gitignore']  # 되돌려도 지금 것을 쓰는 것
OLD={'v2026-12-26': '863efa62cc97', 'v2026-12-26.2': '10c27b796e03', 'v2026-12-26.3': '2e2bd4d90a92', 'v2026-12-26.4': '16a0838a900c', 'v2026-12-26.5': '33072f854774', 'v2026-12-26.6': '8cd69473e3d6', 'v2026-12-26.7': 'f6a28f464d1e'}  # 이름표를 붙이기 시작하기 전의 판
def git(*a,ok=True):
    r=subprocess.run(['git','-c','core.quotepath=off',*a],cwd=R,capture_output=True,text=True)
    if ok and r.returncode:sys.exit(f'git {" ".join(a)}: {r.stderr.strip()}')
    return r.stdout.strip()
tags=lambda:[t for t in git('tag','--list','v*','--sort=creatordate','--merged','HEAD').split('\n')if t]
def revive():
    """이름표가 저장소에 없거나 새로 받은 사본에 빠졌으면 되살린다: 새판 커밋의 제목이 'v날짜 …'이다"""
    have=set(git('tag').split());L=dict(OLD)
    for l in git('log','--format=%H %s').split('\n'):
        h,_,m=l.partition(' ');r=re.match(r'(v\d{4}-\d\d-\d\d(?:\.\d+)?) ',m)
        if r:L[r[1]]=h
    for t,h in L.items():
        if t in have or git('cat-file','-t',h,ok=False)!='commit':continue
        r=subprocess.run(['git','tag','-a',t,h,'-m',re.sub(r'^v\S+ ','',git('show','-s','--format=%s',h))],cwd=R,env={**os.environ,'GIT_COMMITTER_DATE':git('show','-s','--format=%cI',h)},capture_output=True,text=True)
        if r.returncode:sys.exit(r.stderr)
def note(line):
    p=R/'판기록.md';s=p.read_text(encoding='utf-8')if p.exists()else'# 판 기록\n\n새것이 위에 있다. `python3 release.py`가 적는다.\n\n';h,_,b=s.partition('적는다.\n\n');p.write_text(h+'적는다.\n\n'+line+'\n'+b,encoding='utf-8')
# 개발기록.md: 판마다 채워야 하는 칸
ROOMS=['문제','찾은 이','재현','고친 것','새 결정','한계'];FREE=['새 결정','한계'] # FREE: "없음"이라고 적어도 되는 칸
LOG=R/'개발기록.md';SINCE='v2026-12-27'
def rooms(head):
    s=LOG.read_text(encoding='utf-8');m=re.search(r'^## '+re.escape(head)+r'[ \t]*\n(.*?)(?=^## |\Z)',s,re.M|re.S)
    return None if not m else{k:' '.join(v.split())for k,v in re.findall(r'^- ([^:\n]+):(.*?)(?=^- |\n\n|\Z)',m[1],re.M|re.S)}
def lacks(head):
    r=rooms(head)
    if r is None:return[f'개발기록.md에 "{head}"의 기록이 없습니다']
    return[f'개발기록.md의 "{head}"에서 "{k}" 칸이 비어 있습니다'for k in ROOMS if len(r.get(k,''))<(2 if k in FREE else 6)or r.get(k)in('없음','.','-')and k not in FREE]
def gaps():
    p=R/'판기록.md';V=re.findall(r'^- \*\*(v[\d.-]+)\*\*',p.read_text(encoding='utf-8'),re.M)if p.exists()else[]
    return[x for v in V if v>=SINCE for x in lacks(v)]
def record(name):
    L=lacks('다음 판');last=(tags()or[''])[-1];new_=(rooms('다음 판')or{}).get('새 결정','')
    if new_ and new_.rstrip('.')!='없음'and last and not git('diff','--name-only',last,'HEAD','--','설계.md'):L.append('새 결정을 적었는데 설계.md가 앞의 판과 같습니다. 4절에 결정과 까닭을 적으세요')
    if L:sys.exit('\n'.join('✗ '+x for x in L)+'\n이름표를 붙이지 않았습니다. 채우고 커밋한 뒤 다시 하세요.')
    s=LOG.read_text(encoding='utf-8');LOG.write_text(s.replace('## 다음 판\n','## 다음 판\n\n'+'\n'.join(f'- {k}: 'for k in ROOMS)+f'\n\n## {name}\n',1),encoding='utf-8')
def clean():
    if git('status','--porcelain'):sys.exit('저장하지 않은 변경이 있습니다. 먼저 커밋하세요.')
def check():
    subprocess.run([sys.executable,'tests/check.py','--fix'],cwd=R,capture_output=True)
    r=subprocess.run([sys.executable,'tests/check.py'],cwd=R,capture_output=True,text=True);print(r.stdout.strip());return not r.returncode
def new(msg):
    clean();d=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime('%Y-%m-%d');all_=git('tag','--list','v'+d+'*').split();n=d;k=2
    while'v'+n in all_:n=f'{d}.{k}';k+=1
    record('v'+n);note(f'- **v{n}** {msg}')
    p=R/'upd.js';s=p.read_text(encoding='utf-8');s,c=re.subn(r"BUILT='[^']*'",f"BUILT='{n}'",s);assert c==1;p.write_text(s,encoding='utf-8')
    if not check():git('checkout','--','.');sys.exit('검사에 걸려 이름표를 붙이지 않았습니다.')
    git('add','-A');git('commit','-qm',f'v{n} {msg}');git('tag','-a','v'+n,'-m',msg);print(f'v{n} 이름표를 붙였습니다. 올리려면: git push origin main v{n}')
def back(to=None):
    clean();L=tags();cur=now_()
    if not to:
        i=L.index(cur)if cur in L else len(L);to=L[i-1]if i>0 else sys.exit('앞의 판이 없습니다.')
    if to not in L:sys.exit(f'{to}라는 판이 없습니다. python3 release.py 목록')
    now=git('ls-files').split('\n');was=set(git('ls-tree','-r','--name-only',to).split('\n'));keep=lambda f:any(f==k or f.startswith(k+'/')for k in KEEP)
    for f in now:
        if f not in was and not keep(f):git('rm','-q','--',f)
    git('checkout',to,'--',*[f for f in was if not keep(f)])
    note(f'- (되돌림) {cur or'이름 없는 판'} → **{to}**');git('add','-A');git('commit','-qm',f'되돌리기: {cur or'이름 없는 판'}에서 {to}로');bad=[f for f in was if not keep(f)and git('rev-parse',f'{to}:{f}')!=git('rev-parse',f'HEAD:{f}')]
    print(f'앱을 {to}로 되돌렸습니다({"어긋난 파일 "+str(bad)if bad else"모든 파일이 그 판과 같습니다"}). 올리려면: git push origin main\n문답판과 링크판도 되돌리려면: python3 release.py 꺼내기 {to} 폴더');sys.exit(bool(bad))
ver=lambda s:(re.search(r"VERSION='([^']*)'",s)or[0,''])[1]
def now_():  # 지금 앱이 어느 이름표의 판인지 sw.js의 판 번호로 찾는다
    v=ver((R/'sw.js').read_text(encoding='utf-8'));return next((t for t in reversed(tags())if ver(git('show',t+':sw.js',ok=False))==v),'')
def take(to,out):
    out=pathlib.Path(out).resolve();w=pathlib.Path(tempfile.mkdtemp())/'w';git('worktree','add','-q','--detach',str(w),to)
    try:
        if not(w/'build.py').exists():sys.exit(f'{to}에는 build.py가 없습니다(한 원본으로 합치기 전의 판). 클로드의 판 기록에서 되돌리세요.')
        r=subprocess.run([sys.executable,'build.py'],cwd=w,capture_output=True,text=True);print(r.stdout.strip())
        if r.returncode:sys.exit(1)
        out.mkdir(parents=True,exist_ok=True)
        for d in(w/'_build').iterdir():shutil.rmtree(out/d.name,ignore_errors=True);shutil.copytree(d,out/d.name)
        print(f'{out}에 만들었습니다.')
    finally:git('worktree','remove','--force',str(w))
def main():
    a=sys.argv[1:]
    if a:revive()
    if a[:1]==['새판']and len(a)==2:new(a[1])
    elif a[:1]==['되돌리기']and len(a)<3:back(*a[1:])
    elif a[:1]==['꺼내기']and len(a)==3:take(a[1],a[2])
    elif a[:1]==['목록']:
        c=now_()
        for t in reversed(tags()):print('→'if t==c else' ',t,git('tag','-l','--format=%(contents:subject)',t))
    else:print(__doc__)
if __name__=='__main__':main()
