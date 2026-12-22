"""The app's own chances and CONFIRMED (truth.mjs) against the first CONFIRMED, on any spans. argv: a name=span:from:to ... → prints, and data/<out>.json with OUT=<file>"""
import sys,json,os
from lab import *
av=lambda a:sum(a)/2
G=dict(lit=lambda x:x['lit'],right=lambda x:av(x['right']),opposite=lambda x:av(x['opp']),quiet=lambda x:av(x['quiet']),stay=lambda x:x['stay'],perDay=lambda x:x['day'],reach=lambda x:av(x['reach']),late=lambda x:av(x['late']),gone=lambda x:av(x['gone']),hourLater=lambda x:x['after'][0][0],closesHourLater=lambda x:x['all'][0][0])
sure=lambda k:np.fromfile(f'{D}/{k.span}-{k.tf}.sure',np.float32).reshape(-1,3,3)
short=lambda q:{n:round(float(g(q)),1) for n,g in G.items()}
line=lambda n,s:print(f'  {n:22s}',' '.join(f'{a} {b}' for a,b in s.items()),flush=True)
out={}
for arg in sys.argv[1:]:
    name,rest=arg.split('='); span,a,b=rest.split(':'); o=out[name]={'places':{}}; print('=====',name,a,b); K={tf:load(span,tf) for tf in MS}; Z={tf:sure(K[tf]) for tf in MS}
    for tf,k in K.items():
        r=when(k,a,b)
        for d,j in DEP.items():
            old=np.where(k.st[:,j,4]>=2,k.st[:,j,1],0).astype(np.int8); new=np.where(Z[tf][:,j,2]>0,k.st[:,j,1],0).astype(np.int8); o['places'][f'{tf} {d}']={'old':short(tell(old,k,d,r,show=False,H=(12,))),'new':short(tell(new,k,d,r,show=False,H=(12,)))}
    for w in ('old','new'): o['nine '+w]={n:round(float(np.mean([x[w][n] for x in o['places'].values()])),2) for n in G}; line('nine places '+w,o['nine '+w])
    k,u,z=K['M5'],K['M15'],Z['M5']; r=when(k,a,b); c,old=card(k,u); new=np.where(z[:,2,2]>0,c,0).astype(np.int8)
    for n,s in (('card side',c),('card CONFIRMED old',old),('card CONFIRMED new',new)): o[n]=short(tell(s,k,'main',r,show=False,H=(12,))); line(n,o[n])
    p=np.where(c>0,z[:,2,0],z[:,2,1]); i=np.arange(*r); i=i[c[i]!=0]; A,B=k.A[2][i],k.B[2][i]; o['percent']=[]
    for t in ((0,50),(50,60),(60,70),(70,80),(80,90),(90,100)):
        m=(100*p[i]>=t[0])&(100*p[i]<t[1]); x=c[i][m]; o['percent'].append(dict(band=t,share=round(100*float(m.mean()),1),said=round(100*float(p[i][m].mean()),1),was=round(50*float((A[m]==x).mean()+(B[m]==x).mean()),1),opposite=round(50*float((A[m]==-x).mean()+(B[m]==-x).mean()),1)))
    for q in o['percent']: print('  ',q)
if os.environ.get('OUT'): json.dump(out,open(os.environ['OUT'],'w'),indent=1)
