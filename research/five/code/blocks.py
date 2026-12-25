"""how clear an answer 27 days can give: the walk-forward calls of Sep 2025 - Jun 2026, cut into blocks, by M1 opens and closes as the four-week test counts"""
from strict import *; f=DEF['not against (as before)']; w=DEF['main, else H1']; KK=[];SS=[];GG=[]
for i in range(1,7):
    b,b2=barof(F[i-1],f),barof(F[i-1],w,20); kk,pp=F[i]['k'],F[i]['p']; s=np.sign(pp); g=f(s,kk)&(np.abs(pp)>=b); tr=w(s,kk); KK.append(kk[g]); SS.append(s[g]); GG.append((tr.astype(int)+(tr&(np.abs(pp)>=b2)))[g])
k,s,gr=[np.concatenate(x) for x in (KK,SS,GG)]
M=json.load(open('marks.json')); chase={t+j*6e4 for t,sd,kind,_ in M if kind=='chase' for j in range(5)}; v=np.array([t not in chase for t in T[k]]); k,s,gr=k[v],s[v],gr[v]
def won(z,d):
    q=np.isfinite(z)&(z!=0); a=(z[q]>0).astype(float); D=d[q]; u,inv=np.unique(D,return_inverse=True); m=np.bincount(inv); x=np.bincount(inv,a); p=a.mean(); K=len(u); se=np.sqrt(((x-p*m)**2).sum()*K/(K-1))/len(a); t=1.96+2.5/(K-1); return p,p-t*se,p+t*se,len(a)
for nm,q in (('with the trend',gr>0),('STRONG',gr==2),('all shown',gr>=0)):
    kk,ss=k[q],s[q]; print(nm,'whole:',*(f'{lab} {100*won(ss*y[kk],day[kk])[0]:.1f}' for lab,y in (('at open',y0),('5 s',s5),('open a minute late',y1),('60 s',s60)))); d0=day[kk].min(); R=[]
    for b in range(0,11):
        g=(day[kk]>=d0+27*b)&(day[kk]<d0+27*(b+1))
        if g.sum()<100 or day[kk].max()<d0+27*(b+1)-1: continue
        a,l=won((ss*y0[kk])[g],day[kk][g]),won((ss*y1[kk])[g],day[kk][g]); R.append((a,l)); print('  block',b,g.sum(),'calls',f'{100*a[0]:.1f} ({100*a[1]:.1f}-{100*a[2]:.1f}) late {100*l[0]:.1f} ({100*l[1]:.1f}-{100*l[2]:.1f})')
    print('  low over 50 at once:',sum(a[1]>.5 for a,l in R),'and late low over 50:',sum(a[1]>.5 and l[1]>.5 for a,l in R),'late low over 50',sum(l[1]>.5 for a,l in R),'both points over 50:',sum(a[0]>.5 and l[0]>.5 for a,l in R),'of',len(R))
