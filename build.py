"""한 원본에서 여러 판을 만든다. 공개판은 이 폴더 그대로이고, 나머지 판은 editions/<판>/rules.txt(지시서)대로 바꾸어 찍는다.

python3 build.py                 모든 판을 _build/<판>/에 만든다
python3 build.py ask             한 판만
python3 build.py ask --diff 폴더   만든 것과 그 폴더의 다른 점을 보인다

지시서 쓰는 법
  # 설명
  & 이름             editions/<이름>/rules.txt를 먼저 적용한다
  ! 파일 …            이 판에서 빼는 파일(별표를 쓸 수 있다)
  @ 파일 …            아래 지시를 적용할 파일. 여러 개를 적으면 모두에 적용한다
  - 원래 글            여러 줄이면 줄마다 - 를 붙인다. 중간을 줄이려면 ⋯ 를 쓴다
  + 바꿀 글            없으면 지운다. "+< 파일"은 editions/<판>/의 그 파일 내용을 넣는다
  빈 줄로 지시를 나눈다
원래 글은 파일마다 꼭 한 번 나와야 한다. 원본이 바뀌어 맞지 않으면 만들지 않고 알린다. 그래서 빠뜨린 채 지나가지 않는다.
editions/<판>/files/의 파일은 그대로 더한다."""
import sys,re,json,shutil,pathlib,fnmatch,difflib,subprocess
R=pathlib.Path(__file__).resolve().parent;E=R/'editions';OUT=R/'_build'
SKIP=('tests/','editions/','_build/','.github/','.git','build.py','release.py','판기록.md','설계.md','개발기록.md')  # 어느 판에도 넣지 않는 것
MAN={'lib/manual.json':'README.md','lib/manual-en.json':'README.en.md'}
class Bad(Exception):pass
def source():
    L=subprocess.run(['git','-c','core.quotepath=off','ls-files','-co','--exclude-standard'],cwd=R,capture_output=True,text=True).stdout.split('\n')
    return[f for f in L if f and not f.startswith(SKIP)and(R/f).exists()]
def built(s):  # ⟦판⟧과 ⟦완성도⟧를 upd.js의 번호로 바꾼다
    for k,n in(('판','BUILT'),('완성도','STAGE')):
        if f'⟦{k}⟧'in s:s=s.replace(f'⟦{k}⟧',re.search(n+r"='([^']*)'",(R/'upd.js').read_text(encoding='utf-8'))[1])
    return s
def rules(ed):
    drop,todo,files,old,new,n0=[],[],[],None,[],0
    def end():
        nonlocal old,new
        if old is not None:todo.append((f'{ed}/rules.txt {n0}줄',files,'\n'.join(old),built('\n'.join(new))if new else''))
        old,new=None,[]
    for n,l in enumerate((E/ed/'rules.txt').read_text(encoding='utf-8').split('\n'),1):
        if l.startswith('& '):d,t=rules(l[2:].strip());drop+=d;todo+=t
        elif l.startswith('!'):drop+=l[1:].split()
        elif l.startswith('@'):end();files=l[1:].split()
        elif l.startswith('- ')or l=='-':
            if old is None or new:end();old=[];n0=n
            old.append(l[2:])
        elif l.startswith('+< '):new.append((E/ed/l[3:].strip()).read_text(encoding='utf-8').rstrip('\n'))
        elif l.startswith('+ ')or l=='+':new.append(l[2:])
        elif not l.strip()or l.startswith('#'):end()
        else:raise Bad(f'{ed}/rules.txt {n}줄: 알 수 없는 줄입니다: {l[:60]}')
    end();return drop,todo
def apply(s,old,new,where):
    if'⋯'in old:
        m=list(re.finditer('.*?'.join(map(re.escape,old.split('⋯'))),s,re.S))
        if len(m)!=1:raise Bad(f'{where}: 원래 글이 {len(m)}번 나옵니다: {old[:80]}')
        return s[:m[0].start()]+new+s[m[0].end():]
    if s.count(old)!=1:raise Bad(f'{where}: 원래 글이 {s.count(old)}번 나옵니다: {old[:80]}')
    return s.replace(old,new)
def make(ed,out=None):
    # 다른 곳에 다 만든 뒤에 바꾼다. 도중에 실패하면 앞서 만든 것이 그대로 남는다
    out=pathlib.Path(out or OUT/ed);tmp=out.with_name(out.name+'.만드는중');shutil.rmtree(tmp,ignore_errors=True)
    try:fill(ed,tmp);shutil.rmtree(out,ignore_errors=True);tmp.rename(out)
    finally:shutil.rmtree(tmp,ignore_errors=True)
    return out
def fill(ed,out):
    drop,todo=rules(ed);T={};bad=[];now=lambda f:T[f]if f in T else(R/f).read_text(encoding='utf-8');out.mkdir(parents=True)
    src=[f for f in source()if not any(fnmatch.fnmatch(f,d)for d in drop)]
    for d in drop:
        if not any(fnmatch.fnmatch(f,d)for f in source()):bad.append(f'{ed}: 빼라는 {d} 파일이 원본에 없습니다')
    for n,files,old,new in todo:
        for f in files:
            try:T[f]=apply(now(f),old,new,f'{n} {f}')
            except Bad as e:bad.append(str(e))
    if bad:raise Bad('\n'.join(bad))
    for f in src:
        if f in MAN.values():continue
        p=out/f;p.parent.mkdir(parents=True,exist_ok=True)
        if f in MAN:p.write_text(json.dumps({'md':now(MAN[f])},ensure_ascii=False)+('\n'if(R/f).read_text(encoding='utf-8').endswith('\n')else''),encoding='utf-8')
        elif f in T:p.write_text(T[f],encoding='utf-8')
        else:shutil.copyfile(R/f,p)
    x=E/ed/'files'
    for p in sorted(x.rglob('*'))if x.exists()else():
        if p.is_file():q=out/p.relative_to(x);q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
def compare(a,b):
    A={str(p.relative_to(a))for p in a.rglob('*')if p.is_file()};B={str(p.relative_to(b))for p in b.rglob('*')if p.is_file()};L=[]
    for f in sorted(A|B):
        if f not in A:L.append(f'빠짐 {f}')
        elif f not in B:L.append(f'새로 {f}')
        elif(a/f).read_bytes()!=(b/f).read_bytes():L.append(f'바뀜 {f}')
    return L
def main():
    a=sys.argv[1:];d=None
    if'--diff'in a:i=a.index('--diff');d=pathlib.Path(a[i+1]);del a[i:i+2]
    bad=0
    for ed in a or sorted(p.name for p in E.iterdir()if(p/'rules.txt').exists()and p.name!='claude'):
        try:
            o=make(ed);print(f'{ed}: 파일 {sum(p.is_file()for p in o.rglob("*"))}개')
            if d:print('\n'.join(compare(o,d))or'같습니다')
        except Bad as e:bad=1;print(e)
    sys.exit(bad)
if __name__=='__main__':main()
