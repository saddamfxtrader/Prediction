"""no method may see the future: the numbers of a series that stops 300 candles earlier must be the same up to there. Prints the largest difference of every family"""
import sys,json; from cache import *
tf='M5'; k,a,b,y,c=parts(tf)[2]; k=cut(k,0,9000); s=cut(k,0,8700); out={}
for d in DEP:
    A,B=fams(k,d),fams(s,d); X,_,n=rel(k,d); Z,_,_=rel(s,d); A['rel']=({x:X[:,i] for i,x in enumerate(n)},{}); B['rel']=({x:Z[:,i] for i,x in enumerate(n)},{})
    for f in A:
        for p in (0,1):
            for x in A[f][p]: u,v=np.asarray(A[f][p][x])[2500:8700],np.asarray(B[f][p][x])[2500:8700]; e=float(np.nanmax(np.abs(u-v)/(1+np.abs(v)))) if (np.isfinite(u)==np.isfinite(v)).all() else np.inf; out[f]=max(out.get(f,0),e)
print(out); print('numbers per place',sum(len(A[f][0])+len(A[f][1]) for f in A),{f:len(A[f][0])+len(A[f][1]) for f in A}); json.dump(out,open('r100/causal.json','w'))
