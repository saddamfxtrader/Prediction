"""the replayed page against the learned model in Python, two weeks of June: every minute with a call, its side and grade, and how often it was right"""
from strict import *; z=np.load('june.npz'); a,b=ms('2026-06-01'),ms('2026-06-15'); t=T[z['k']]; q=(t>=a)&(t<b)&z['on']; mk={}
for x,sd,kind,_ in json.load(open('marks.json')):
    for j in range(5): mk[x+j*6e4]=(sd,kind)
py={}
for tt,s,g,k in zip(t[q],z['s'][q],z['g'][q],z['k'][q]):
    d=mk.get(tt)
    if d and (d[1]=='chase' or d[0]==-s): continue
    py[int(tt)]=(int(s),int(g),int(np.sign(y0[k])),int(np.sign(y1[k])))
js={int(x['T']):(x['side'],x['grade'],x['move'],x['late']) for x in json.load(open('june-calls.json'))}
print(len(py),'calls in Python',len(js),'on the replayed page; only one of them has it',len(set(py)^set(js)),'; another side, grade or outcome',sum(py[x]!=js[x] for x in py if x in js))
