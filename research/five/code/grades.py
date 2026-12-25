from strict import *; f=DEF['not against (as before)']; w=DEF['main, else H1']; K_=[];S_=[];G=[];FI=[]
def pick(z,b,b2):
    k,p=z['k'],z['p']; s=np.sign(p); on=f(s,k)&(np.abs(p)>=b); tr=on&w(s,k); st=tr&(np.abs(p)>=b2); prev=np.r_[False,on[:-1]&(s[:-1]==s[1:])&(np.diff(k)==1)]; return k[on],s[on],(tr.astype(int)+st)[on],(~prev)[on]
B=[]
for i in range(1,7): b,b2=barof(F[i-1],f),barof(F[i-1],w,20); B.append((round(float(b),4),round(float(b2),4))); r=pick(F[i],b,b2); [L.append(x) for L,x in zip((K_,S_,G,FI),r)]
print(B); both=dict(k=np.concatenate([F[5]['k'],F[6]['k']]),p=np.concatenate([F[5]['p'],F[6]['p']])); print('bars for the page',barof(both,f),barof(both,w,20))
a,s,g,fi=[np.concatenate(L[:5]) for L in (K_,S_,G,FI)]; q=T[a]>=ms('2025-10-01'); a,s,g,fi=a[q],s[q],g[q],fi[q]
M=json.load(open('marks.json')); chase={t+j*6e4:sd for t,sd,kind,_ in M if kind=='chase' for j in range(5)}; ag=np.array([chase.get(t,0) for t in T[a]])*s<0; print('against DON\'T CHASE by grade',[int((ag&(g==j)).sum()) for j in range(3)])
v=~ag; show('SHOWN: all',a[v],s[v],273)
for j,nm in ((2,'STRONG'),(1,'with the trend, not STRONG'),(0,'no clear trend')): show(nm,a[v&(g==j)],s[v&(g==j)],273); show('   July',K_[5][G[5]==j],S_[5][G[5]==j],13)
show('with the trend, STRONG or not',a[g>0],s[g>0],273); show('first of a run, with the trend',a[fi&(g>0)],s[fi&(g>0)],273); show('later in a run, with the trend',a[~fi&(g>0)],s[~fi&(g>0)],273)
