"""금리 인상기에 국내 4대 금융지주 주가가 어땠나 — docs/연구_조류_섹터기울기_근거_2026-12-26.md 「직접 잰 것」의 재현(2026-12-26).
먼저(web/에서): npx wrangler d1 execute woodsman-db --remote --json --command "SELECT substr(date,1,7) d, value v FROM MacroPoint WHERE seriesKey='kr_policy_rate' ORDER BY date" > <폴더>/kr.json
실행: python -X utf8 연구_금리_은행주_재현.py <폴더>
주가는 Naver 월말 종가(배당 제외) · 은행은 그때 상장돼 있던 곳의 단순 평균 · 구간은 첫 변경 전달 말 → 마지막 변경 달 말."""
import json,re,sys,urllib.request
S=sys.argv[1]; k=[(x['d'],x['v']) for x in json.load(open(S+'/kr.json',encoding='utf-8'))[0]['results']]
print('금리 변화',[(b[0],a[1],b[1]) for a,b in zip(k,k[1:]) if a[1]!=b[1] and b[0]>'2004'])
def g(c):
    u=f"https://api.finance.naver.com/siseJson.naver?symbol={c}&requestType=1&startTime=20020101&endTime=20261226&timeframe=month"
    x=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=20).read().decode('utf-8','replace')
    r={a[:4]+'-'+a[4:6]:float(b) for a,b in re.findall(r'\["(\d{8})",\s*[\d.]+,\s*[\d.]+,\s*[\d.]+,\s*([\d.]+)',x)}
    return r
P={n:g(c) for n,c in dict(KB='105560',신한='055550',하나='086790',우리='316140',KOSPI='KOSPI').items()}
print({n:(min(p),max(p),len(p)) for n,p in P.items()})
import random,statistics as st
R=dict(k); K=P['KOSPI']; B=('KB','신한','하나','우리')
ms=[m for m in sorted(K) if m in R]
def ex(a,b,only=None):
    bs=[P[n][b]/P[n][a]-1 for n in (only or B) if a in P[n] and b in P[n]]
    return (st.mean(bs),K[b]/K[a]-1,len(bs)) if bs else None
E=[(b,round(R[b]-R[a],2),ex(a,b)) for a,b in zip(ms,ms[1:])]; E=[(m,r,x[0]-x[1]) for m,r,x in E if x]
h=[e[2] for e in E if e[1]>0]; o=[e[2] for e in E if e[1]<=0]; diff=st.mean(h)-st.mean(o)
random.seed(1); allv=[e[2] for e in E]; N=20000; c=0
for _ in range(N):
    s=random.sample(range(len(allv)),len(h)); t=sum(allv[i] for i in s); m=t/len(h)-(sum(allv)-t)/(len(allv)-len(h)); c+=abs(m)>=abs(diff)
print('올린달-나머지 %.2f%%p 순열 p=%.3f'%(100*diff,c/N))
print('올린 달 목록',[(m,round(100*x,1)) for m,r,x in E if r>0])
print('신한만', st.mean([ex(a,b,('신한',))[0]-ex(a,b,('신한',))[1] for a,b in zip(ms,ms[1:]) if R[b]>R[a]]))
for lag in (1,3,6,12):
    v=[];w=[]
    for i,m in enumerate(ms):
        if i+lag<len(ms):
            x=ex(m,ms[i+lag]); 
            if x and i: (v if R[m]>R[ms[i-1]] else w).append(x[0]-x[1])
    print('인상 뒤',lag,'개월 초과 %.1f%%(n=%d · 이긴 %.0f%%) 그 밖 %.1f%%'%(100*st.mean(v),len(v),100*st.mean(z>0 for z in v),100*st.mean(w)))
al=sorted(K)
pr=lambda m: al[al.index(m)-1]
for n,a,b in (('인상 05-10~08-08','2005-10','2008-08'),('인하 08-10~09-02','2008-10','2009-02'),('인상 10-07~11-06','2010-07','2011-06'),('인하 12-07~16-06','2012-07','2016-06'),('인상 17-11~18-11','2017-11','2018-11'),('인하 19-07~20-05','2019-07','2020-05'),('인상 21-08~23-01','2021-08','2023-01'),('인하 24-10~25-05','2024-10','2025-05'),('인상 26-07~26-11','2026-07','2026-11'),('인상 26-07~26-12','2026-07','2026-12')):
    x=ex(pr(a),b); print(n,'은행 %.1f%% KOSPI %.1f%% 차 %.1f · n%d'%(100*x[0],100*x[1],100*(x[0]-x[1]),x[2]),{q:round(100*(P[q][b]/P[q][pr(a)]-1),1) for q in B if pr(a) in P[q] and b in P[q]})
