from t2 import *
H=12
for tag in ('next12-0','next3-0','next48-0'):
    H=int(tag[4:-2]); qa,qb=np.load(tag+'-a.npy'),np.load(tag+'-b.npy'); print('#####',tag)
    for k,u,p,r,n in R:
        q=qa if k is a5 else qb; c,s=card(k,u); a,b=r; i=np.arange(a,b-H); mv=(k.c[i+H]-k.c[i])/k.ref[i]
        for nm,x in (('card side',c),('CONFIRMED',s),('learned .8',sig(p,.8))):
            o=[]; d=x[i]; on=d!=0; e=d*(q[i]-.5)
            for lo,hi in ((-1,-.06),(-.06,-.03),(-.03,0),(0,.03),(.03,.06),(.06,1)):
                m=on&(e>=lo)&(e<hi)
                if m.sum()>100: o.append(f'{100*m.sum()/on.sum():3.0f}%:{100*np.mean(d[m]*mv[m]>0):.1f}({np.mean(d[m]*mv[m]):+.2f})')
                else: o.append('   -   ')
            print(f'{n:5s}{nm:11s} base {100*np.mean(d[on]*mv[on]>0):.1f} | share:right(mean) by forecast against..for the side',' '.join(o))
