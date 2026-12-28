"""코드끼리 어긋난 곳을 찾는다(브라우저 없이). python3 tests/check.py  /  python3 tests/check.py --fix 는 sw.js의 판 번호와 앱 안 사용법을 맞춘다"""
import re,sys,json,hashlib,pathlib,subprocess
R=pathlib.Path(__file__).resolve().parent.parent;bad=[];rd=lambda p:(R/p).read_text(encoding='utf-8')
if'--fix'in sys.argv:
    for a,b in(('README.md','lib/manual.json'),('README.en.md','lib/manual-en.json')):
        end='\n'if rd(b).endswith('\n')else'';(R/b).write_text(json.dumps({'md':rd(a)},ensure_ascii=False)+end,encoding='utf-8')
sw=rd('sw.js');core=re.findall(r'"([^"]+)"',sw[sw.index('CORE='):sw.index('];')])
# 1. 설치형이 미리 받는 파일이 모두 있고, 판 번호가 그 내용과 맞는다. 어긋나면 이용자의 앱이 새 판을 받지 못한다
import base64
own={f:base64.b64encode(hashlib.sha256((R/f).read_bytes()).digest()).decode()for f in sorted(str(p.relative_to(R))for d in('lib','icons')for p in(R/d).rglob('*')if p.is_file())if f not in core}
lib='const LIB={'+',\n'.join(f"'{k}':'{x}'"for k,x in own.items())+'};'
if'--fix'in sys.argv:sw=re.sub(r'const LIB=\{[^}]*\};',lambda m:lib,sw)
elif lib not in sw:bad.append('sw.js의 LIB가 lib·icons의 내용과 다릅니다. python3 tests/check.py --fix')
h=hashlib.sha1(lib.encode())
for f in core:
    p=R/('index.html'if f=='./'else f)
    if p.exists():h.update(p.read_bytes())
    else:bad.append(f'sw.js CORE에 있는 {f} 파일이 없습니다')
v=h.hexdigest()[:10]
if'--fix'in sys.argv:(R/'sw.js').write_text(re.sub(r"VERSION='\w+'",f"VERSION='{v}'",sw),encoding='utf-8')
elif f"VERSION='{v}'"not in sw:bad.append(f'sw.js의 VERSION이 내용과 다릅니다. 맞는 값: {v}')
# 2. load.js가 부르는 파일이 모두 있고 미리 받는 목록에도 있다
ld=rd('load.js');names=set(re.findall(r"'([\w-]+\.js)'",ld));both=re.search(r'\^\((.*?)\)/',ld).group(1).split('|')
for f in names:
    for d in('',)if f.split('.')[0]in both or f in('ui.js',)else('','en/'):
        g=('en/'if f=='ui.js'else d)+f
        if not(R/g).exists():
            if g not in('en/pwa.js',):bad.append(f'load.js가 부르는 {g} 파일이 없습니다')
        elif g not in core:bad.append(f'{g}가 sw.js CORE에 없습니다. 인터넷 없이 쓰면 빠집니다')
# app.js는 세 화면에서 돈다. 한 화면에만 단추를 넣으면 다른 화면에서 앱이 멈춘다
ids=lambda f:set(re.findall(r'\bid="?([\w-]+)',rd(f)));top=ids('index.html')-{'install','hint','off'}  # 설치에만 쓰는 셋은 뺀다
for f in('wide.html','rec.html'):
    if top-ids(f):bad.append(f'{f}에 index.html의 {", ".join(sorted(top-ids(f)))}가 없습니다')
# 3. 앱 안 사용법이 README와 같다
for a,b in(('README.md','lib/manual.json'),('README.en.md','lib/manual-en.json')):
    if json.loads(rd(b))['md']!=rd(a):bad.append(f'{b}가 {a}와 다릅니다')
# 4. 한국어 코드와 영어 코드의 뼈대가 같다. 글자(문자열)를 지우고 줄마다 견준다
def bones(p):
    s=re.sub(r'^\s*//.*$','',rd(p),flags=re.M);out=[];i=0;n=len(s)
    while i<n:
        c=s[i]
        if c in'\'"`':
            q=c;i+=1
            while i<n and s[i]!=q:i+=2 if s[i]=='\\'else 1
            i+=1;out.append('S');continue
        out.append(c);i+=1
    return re.findall(r'[A-Za-z_$][\w$]*',''.join(out))
import collections
for p in sorted((R/'en').glob('*.js')):
    k=R/p.name
    if not k.exists():continue
    a,b=collections.Counter(re.findall(r'(?:function |const |let )([\w$]{2,})',rd(p.name))),collections.Counter(re.findall(r'(?:function |const |let )([\w$]{2,})',rd('en/'+p.name)))
    d=[x for x in(a-b)|(b-a)]
    if d:bad.append(f'{p.name}와 en/{p.name}의 이름이 다릅니다: {", ".join(d[:8])}')
    la,lb=len([x for x in rd(p.name).split('\n')if x.strip()and not x.strip().startswith('//')]),len([x for x in rd('en/'+p.name).split('\n')if x.strip()and not x.strip().startswith('//')])
    if la!=lb and p.name!='book.js':bad.append(f'{p.name}({la}줄)와 en/{p.name}({lb}줄)의 줄 수가 다릅니다')
    for w in('addEventListener','localStorage','idb(','.hidden=','await '):
        x,y=rd(p.name).count(w),rd('en/'+p.name).count(w)
        if x!=y:bad.append(f'{p.name}와 en/{p.name}: "{w}"가 {x}번과 {y}번으로 다릅니다')
# 밖에서 받는 부품에 모두 지문이 있다
pt=rd('parts.js');have=set(re.findall(r"^'([^']+)':'[\w+/=]{44}'",pt,re.M));js=[*R.glob('*.js'),*(R/'en').glob('*.js')]
for p in js:
    if p.name=='parts.js':continue
    t=p.read_text(encoding='utf-8')
    for u in set(re.findall(r"cdn\.jsdelivr\.net/npm/([^'\"`\s]+@[\d.]+/[^'\"`\s]+\.(?:js|mjs|wasm))['\"`]",t))|set(re.findall(r"(?<!CD)N\+'([^']+\.js)'",t))|{'@audio/'+x for x in re.findall(r"CDN\+'([^']+\.js)'",t)}:
        if u not in have:bad.append(f'{p.name}: 밖에서 받는 {u}의 지문이 parts.js에 없습니다')
    for u in re.findall(r'https://(?:unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh)[^\'"`]*',t):bad.append(f'{p.name}: 확인하지 않는 곳에서 받습니다: {u}')
# 설계.md에 모든 파일과 저장 이름이 있고, 없어진 파일은 없다
ds=rd('설계.md');tok=set(re.findall(r'`([^`\n]+)`',ds));src=[p for p in[*R.glob('*.js'),*R.glob('*.html'),*(R/'en').glob('*.js'),*(R/'editions/ask').rglob('*.js'),*(R/'editions/kit').rglob('*.js')]]
files=[p.name for p in[*R.glob('*.js'),*R.glob('*.html'),*R.glob('*.py'),*R.glob('*.webmanifest')]]+['lib/'+p.name for p in(R/'lib').iterdir()]+['tests/'+p.name for p in(R/'tests').glob('*.py')if p.name!='run_en.py']
for f in files:
    if f not in tok:bad.append(f'설계.md의 파일 표에 {f}가 없습니다')
for t in tok:
    if re.fullmatch(r'(?:(?:lib|tests|en)/)?[\w.-]+\.(?:js|html|py)',t)and not(R/t).exists():bad.append(f'설계.md에 있는 {t} 파일이 없습니다')
KEY=[r"\bidb\('([a-z]+:?)'",r"\bstore\.[gs]et\('([^']+)'",r"(?:local|session)Storage\.\w+Item\('([^']+)'",r"\b(?:put|get)\('([a-z]:)'",r"\bput\('(rec:?)'",r"\bls\('([a-z]+)'",r"\bset\('(bk\w)'",r"caches\.open\('([^']+)'",r"indexedDB\.open\('([^']+)'"]
for p in src:
    t=p.read_text(encoding='utf-8')
    for k in{k for r in KEY+([r"\b(?:load|store)\('([a-z]+)',"]if p.name=='aloud.js'else[])for k in re.findall(r,t)}-{'t'}:
        if k not in tok:bad.append(f'{p.relative_to(R)}: 저장 이름 {k}가 설계.md의 3절에 없습니다')
    for n,ver in re.findall(r"indexedDB\.open\('([^']+)',(\d+)",t):
        if ver!='1':bad.append(f'{p.relative_to(R)}: IndexedDB {n}의 판 번호를 올리면 앞의 판으로 되돌릴 수 없습니다(설계.md 3절)')
# 개발기록.md에 판마다의 기록이 다 찼다
sys.path.insert(0,str(R));import release
bad+=release.gaps()
# 5. 문법
import shutil,tempfile
if shutil.which('node'):
    for p in[*R.glob('*.js'),*(R/'en').glob('*.js')]:
        with tempfile.NamedTemporaryFile('w',suffix='.mjs',encoding='utf-8',delete=False)as t:t.write(p.read_text(encoding='utf-8'))
        r=subprocess.run(['node','--check',t.name],capture_output=True,text=True)
        if r.returncode:bad.append(f'{p.relative_to(R)} 문법 오류: {r.stderr.splitlines()[-3:]}')
        pathlib.Path(t.name).unlink()
# 6. 다른 판의 지시서가 지금 원본과 맞는다
sys.path.insert(0,str(R));import build
for e in sorted(p.name for p in(R/'editions').iterdir()if(p/'rules.txt').exists()and p.name!='claude'):
    try:build.make(e)
    except build.Bad as x:bad.append(str(x))
print('\n'.join('✗ '+x for x in bad)or f'통과: 파일 {len(core)}개, 판 {v}');sys.exit(bool(bad))
