import json,re
L=json.load(open('ranked.json'))
I=[1,2,3,5,6,8,10,11,14,16,17,19,22,26,30,34,39,40,44,46,47,51,58,60,64,66,68,70,71,72,76,78,79,83,84,89,92,93,98,102,103,104,112,114,115,119,122,125,126,134,135,136,137,138,140,141,142,143,149,150,152,157,160,163,166,168,176,184,193,196,201,206,208,209,210,211,217,220,221,230,233,262,266,268,274,276,280,287,288,296,306,308,313,315,323,328,332,335,340,342,347,349,354,355,356,357,367,388,389,394,398,399,418,419,436,437,449,454,456,460,462,464,465,481,485,487,497,503,505,507,509,514,516,536]
K=['time series momentum$','trend filtering methods','which trend is your friend','bayesian online changepoint','ell_1 trend|l1 trend|ℓ1 trend','minirocket|rocket','deeplob','tree-based models still|tabular','probability of backtest','deep momentum','hidden markov model filter','ehlers|supersmoother','kaufman','hampel|savitzky','path signature|signature method','quarter-hour','turning point','quickest','labeling|labelling','trend scanning','conformal','patchtst|are transformers effective','intraday momentum|intraday time series','crypto factor|common risk factors in crypto']
extra=[]
for i,w in enumerate(L):
    if i in I: continue
    if any(re.search(k,w['title'].lower()) for k in K): extra.append(i)
print('extra candidates',len(extra))
for i in extra: print(i,L[i]['year'],L[i]['cited'],L[i]['title'][:110])
json.dump(I,open('I.json','w'))
def out(I,f):
    with open(f,'w') as h:
        for i in I:
            w=L[i]; h.write(f"[{i}] {w['title'][:140]} ({w['year']}, {w['venue'][:30]}, cited {w['cited']})\n{re.sub(r'<[^>]+>','',w['abstract'])[:1500]}\n")
out(I[:72],'abs1.txt'); out(I[72:],'abs2.txt')
