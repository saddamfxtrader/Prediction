"""the same check for the networks' input and for MiniRocket's numbers"""
import sys,os; os.environ['NOM1']='1'; from cache import *; import re
src=open('net.py').read(); exec(re.search(r'def look\(k\):.*?\n(?=X=\[\])',src,re.S).group(0))
from rocket import feats_
k,a,b,y,c=parts('M5')[2]; k=cut(k,0,9000); s=cut(k,0,8700); u,v=look(k)[0][:8700],look(s)[0]; print('network input',float(np.abs(u-v).max())); 
for d in DEP: print('minirocket',d,float(np.abs(feats_(k,d)[:8700]-feats_(s,d)).max()))
