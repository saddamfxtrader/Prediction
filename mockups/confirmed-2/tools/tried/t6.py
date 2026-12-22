from t2 import *
import glob
NOW=[card(k,u) for k,u,_,_,_ in R]; CACHE={}
def many(f,H=()):
    """f(r index) -> signal; the mean over the three learn years, and VAL"""
    q=[tell(f(j),R[j][0],'main',R[j][3],show=False,H=(12,)) for j in range(4)]; return q
def row(q):
    m=lambda g:(np.mean([g(x) for x in q[:3]]),g(q[3])); av=lambda a:sum(a)/2
    return ' '.join(f'{n} {x:5.1f} |{v:5.1f} ' for n,(x,v) in dict(lit=m(lambda x:x['lit']),rightA=m(lambda x:x['right'][0]),rightB=m(lambda x:x['right'][1]),oppA=m(lambda x:x['opp'][0]),oppB=m(lambda x:x['opp'][1]),quiet=m(lambda x:av(x['quiet'])),stay=m(lambda x:x['stay']),day=m(lambda x:x['day']),reach=m(lambda x:av(x['reach'])),late=m(lambda x:av(x['late'])),gone=m(lambda x:av(x['gone'])),after=m(lambda x:x['after'][0][0])).items())
def prec(q): return np.mean([sum(x['right'])/2 for x in q[:3]])
def match(P,want,keep=0.):
    lo,hi=.4,.97
    for _ in range(12):
        t=(lo+hi)/2; q=many(lambda j:sig(P[j],t,t-keep if keep else None)); 
        if prec(q)<want: lo=t
        else: hi=t
    return hi,many(lambda j:sig(P[j],hi,hi-keep if keep else None))
def probs(tag): a,b=np.load(f'p-main{tag}-a.npy'),np.load(f'p-main{tag}-b.npy'); return [a,b,b,b]
if __name__=='__main__':
    qc=many(lambda j:NOW[j][0]); qs=many(lambda j:NOW[j][1]); print('each number: the mean of 2022, 2024, 2025 (left-out blocks) | validation'); print('CARD side now     ',row(qc)); print('CONFIRMED now     ',row(qs))
    for tag in sys.argv[1:]:
        P=probs(tag)
        for nm,q0 in (('=CONF',qs),('=CARD',qc)):
            t,q=match(P,prec(q0)); print(f'{tag:12s}{nm} {t:.3f}',row(q),flush=True)
