"""Merge conflicts inside very long lines: splits the three versions into small pieces, lets git merge those, joins them again. usage: linemerge.py [files] (default: all files in conflict)"""
import subprocess,sys,re,os,tempfile
def g(*a): return subprocess.run(['git',*a],capture_output=True)
fs=sys.argv[1:] or g('diff','--name-only','--diff-filter=U').stdout.decode().split()
cut=lambda s: re.sub(r'(, |; |\{ |\} |\. |\| )',lambda m:m.group(1)+'\x01\n',s)
for f in fs:
    v=[g('show',f':{i}:{f}').stdout.decode() for i in (2,1,3)]; t=[]
    for x in v:
        h=tempfile.NamedTemporaryFile('w',delete=False,suffix='.m'); h.write(cut(x)); h.close(); t.append(h.name)
    r=subprocess.run(['git','merge-file','-p','-L','OURS','-L','BASE','-L','THEIRS',*t],capture_output=True); s=r.stdout.decode()
    n=s.count('<<<<<<< OURS')
    if n==0: open(f,'w').write(s.replace('\x01\n','')); g('add',f); print('merged',f)
    else:
        print('LEFT',n,f)
        for m in list(re.finditer(r'<<<<<<< OURS\n(.*?)=======\n(.*?)>>>>>>> THEIRS\n',s,re.S))[:8]: print('  OURS  ',m.group(1).replace('\x01\n','')[:700],'\n  THEIRS',m.group(2).replace('\x01\n','')[:700])
    for x in t: os.unlink(x)
