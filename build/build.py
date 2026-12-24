"""python build/build.py <scratch dir> : L.npy + poster + Natural Earth -> docs/data.json"""
import sys,json,math,re,numpy as np
from collections import defaultdict
from shapely.geometry import shape,Polygon,MultiPolygon,LineString,Point
from shapely.ops import unary_union,polylabel
from shapely import affinity
import topo; from names import LAB; from fitlabels import Fitter
S=sys.argv[1]; ids=['sea']+list(LAB)+['BHR']; ALL=ids[1:]
IX={'sea':0,**{k:i+1 for i,k in enumerate(ALL)}}; ix=lambda n:IX.get(n,len(ALL)+1)   # neighbour codes: 0 sea, 1.. = position in data.json, last = disputed area with no country of its own
T=topo.rings(np.load(S+'/L.npy'),ids)
C0=np.array([999.4,1006.5])
# ---------- geography
FIX={'PSX':'PSE','KOS':'XKX','SDS':'SSD','CYN':'CYP','HKG':'CHN','MAC':'CHN','KAS':'_KAS'}
SOV={'US1':'USA','GB1':'GBR','NZ1':'NZL','NL1':'NLD','FR1':'FRA','FI1':'FIN','DN1':'DNK','AU1':'AUS','CH1':'CHN'}
feats=json.load(open(S+'/ne/ne_50m_admin_0_countries.geojson'))['features']
polys=defaultdict(list); meta={}
for f in feats:
    p=f['properties']; k=FIX.get(p['ADM0_A3'],p['ADM0_A3'])
    if k not in ALL and k not in('_KAS','ATA'): k=SOV[p['SOV_A3']]
    if p['ADM0_A3'] in ALL or p['ADM0_A3'] in('PSX','KOS','SDS'): meta[k]=(p['NAME_LONG'],p['ISO_A2_EH'],p['CONTINENT'])
    g=shape(f['geometry']); polys[k]+=list(g.geoms) if g.geom_type=='MultiPolygon' else [g]
polys['GUF']=[p for p in polys['FRA'] if p.centroid.x<-51 and p.centroid.x>-55 and 1<p.centroid.y<6]
polys['FRA']=[p for p in polys['FRA'] if p not in polys['GUF']]
ata=max(polys.pop('ATA'),key=lambda p:p.area)
for k in('CHN','CYP'): u=unary_union(polys[k]); polys[k]=list(u.geoms) if u.geom_type=='MultiPolygon' else [u]
for k in('RUS','FJI'):
    W=[p for p in polys[k] if p.bounds[0]<-179.99]; E=[p for p in polys[k] if p not in W]
    u=unary_union(E+[affinity.translate(p,360) for p in W]); polys[k]=list(u.geoms)
A1,A2,A3,A4=1.340264,-.081106,.000893,.003796; M=math.sqrt(3)/2; LON0=11.5; K=2700/(2*2.7066)
def ee(P):
    P=np.asarray(P,float); th=np.arcsin(M*np.sin(np.radians(P[:,1]))); t2=th*th; t6=t2**3
    x=np.radians(P[:,0]-LON0)*np.cos(th)/(M*(A1+3*A2*t2+t6*(7*A3+9*A4*t2))); y=th*(A1+A2*t2+t6*(A3+A4*t2))
    return np.c_[x*K,-y*K]
def area(P): return abs(np.sum(P[:-1,0]*P[1:,1]-P[1:,0]*P[:-1,1]))/2
def cc(r):   # normalise orientation: positive shoelace in (lon,-lat) for outers, matching topo
    return r
okey=lambda p:(round(p[0],6),round(p[1],6))
size={k:math.sqrt(max(area(ee(p.exterior.coords)) for p in v)) for k,v in polys.items()}
# keep polygons
OV={'MYS':(102,4),'IDN':(114,-1),'DNK':(9.3,56),'KIR':(173.1,1.4)}   # which piece is the main one, when it is not the largest
keep=[]
for k,v in polys.items():
    v=sorted(v,key=lambda p:-area(ee(p.exterior.coords)))
    if k in OV: m=min(v,key=lambda p:p.distance(Point(OV[k]))); v=[m]+[p for p in v if p is not m]
    lim=.5 if size[k]>6 else 0
    for n,p in enumerate(v):
        if n==0 or (area(ee(p.exterior.coords))>lim and n<(400 if size[k]>6 else 14)): keep.append((k,n,p))
own=defaultdict(set); R=[]
for k,n,p in keep:
    for h,r in enumerate([p.exterior]+list(p.interiors)):
        q=[okey(c) for c in r.coords]; q=[a for a,b in zip(q,q[1:]) if a!=b]; q.append(q[0])
        s=sum(a[0]*-b[1]+b[0]*a[1] for a,b in zip(q,q[1:]))
        if (s>0)!=(h==0): q=q[::-1]
        R.append((k,n,h,q))
        for a,b in zip(q,q[1:]): own[frozenset((a,b))].add(k)
SC=ee([(0,0),(1,0)]); 
def simp(pts,tol):
    """simplify in map space, then densify in lon/lat; canonical direction so both neighbours agree"""
    rev=pts[0]>pts[-1]; q=pts[::-1] if rev else pts
    P=ee(q); 
    # Douglas-Peucker index selection
    idx={0,len(P)-1}; st=[(0,len(P)-1)]
    while st:
        i,j=st.pop()
        if j-i<2: continue
        a,b=P[i],P[j]; d=b-a; L2=d@d; m=P[i+1:j]
        t=np.clip(((m-a)@d)/L2,0,1) if L2>0 else np.zeros(len(m)); e=np.hypot(*(m-a-t[:,None]*d).T); w=int(e.argmax())
        if e[w]>tol: idx.add(i+1+w); st+=[(i,i+1+w),(i+1+w,j)]
    q=[q[i] for i in sorted(idx)]; o=[q[0]]
    for a,b in zip(q,q[1:]):
        N=max(1,math.ceil(max(abs(a[0]-b[0])*math.cos(math.radians(a[1])),abs(a[1]-b[1]))/2)); o+=[(a[0]+(b[0]-a[0])*i/N,a[1]+(b[1]-a[1])*i/N) for i in range(1,N+1)]
    return np.array(o[::-1] if rev else o)
def runs(k,q):
    nb=[]
    for a,b in zip(q,q[1:]):
        o=own[frozenset((a,b))]-{k}; nb.append(next(iter(o)) if o else 'sea')
    n=len(nb); st=[i for i in range(n) if nb[i]!=nb[i-1]]
    tol=lambda o:min(.32,min(size[k],size.get(o,1e9))/40)
    if not st:
        i=min(range(n),key=lambda i:q[i]); r=q[i:-1]+q[:i+1]
        h=len(r)//2; far=max(range(len(r)),key=lambda j:(math.dist(r[0],r[j]),r[j]))
        return [(nb[0],np.vstack([simp(r[:far+1],tol(nb[0])),simp(r[far:],tol(nb[0]))[1:]]))]
    out=[]
    for a,b in zip(st,st[1:]+[st[0]+n]):
        out.append((nb[a],simp([q[i%n] for i in range(a,b+1)],tol(nb[a]))))
    return out
geo=defaultdict(dict)
for k,n,h,q in R:
    geo[k].setdefault(n,[]).append(runs(k,q))
# ---------- matching
def prm(P,f=lambda x:x):
    X=f(P); s=np.r_[0,np.cumsum(np.hypot(*np.diff(X,axis=0).T))]; return s/s[-1] if s[-1]>0 else np.linspace(0,1,len(P))
def interp(P,s,u): return np.c_[np.interp(u,s,P[:,0]),np.interp(u,s,P[:,1])]
def zipup(gp,tp,gl,tl):
    """gp lon/lat polyline, tp poster polyline -> merged vertices; gl,tl = per-segment neighbour code"""
    gs,ts=prm(gp,ee),prm(tp); u=np.unique(np.round(np.r_[gs,ts],7)); u=u[np.r_[True,np.diff(u)>1e-5]]; u[-1]=1
    m=(u[1:]+u[:-1])/2
    return interp(gp,gs,u),interp(tp,ts,u),np.asarray(gl)[np.clip(np.searchsorted(gs,m)-1,0,len(gl)-1)],np.asarray(tl)[np.clip(np.searchsorted(ts,m)-1,0,len(tl)-1)]
def flat(rs):
    P=[rs[0][1][:1]];L=[];st=[]
    for n,p in rs: st.append(len(L)); P.append(p[1:]); L+=[ix(n)]*(len(p)-1)
    return np.vstack(P),L,st
rotT=lambda P:np.c_[-(P[:,1]-C0[1]),P[:,0]-C0[0]]     # poster (east up) -> north up
def cyc(P,L,i,j):
    """vertices i..j (cyclic, inclusive) of closed polyline"""
    n=len(L); 
    if j<=i: j+=n
    ix=[a%n for a in range(i,j+1)]; return P[ix],[L[a] for a in ix[:-1]]
stats=dict(exact=0,partial=0,none=[])
def match(k,G,Tr):
    gp,gl,gs=flat(G); tp,tl,ts=flat(Tr); nG,nT=len(G),len(Tr); anchors=[]
    if nG>1 and nT>1:
        gn=[(G[i-1][0],G[i][0]) for i in range(nG)]; tn=[(Tr[i-1][0],Tr[i][0]) for i in range(nT)]
        norm=lambda X:(X-X.mean(0))/(X.std()+1e-9)
        gx=norm(ee(gp))[gs]; tx=norm(rotT(tp))[ts]
        W=np.zeros((nG,nT))
        for i in range(nG):
            for j in range(nT):
                e=(gn[i][0]==tn[j][0])+(gn[i][1]==tn[j][1]); near=math.exp(-math.dist(gx[i],tx[j]))
                W[i,j]=3+near if e==2 else (1+.5*near if e==1 else 0)
        best=(-1,[])
        for r in range(nT):
            D=np.zeros((nG+1,nT+1))
            for i in range(nG):
                for j in range(nT): D[i+1,j+1]=max(D[i,j+1],D[i+1,j],D[i,j]+W[i,(j+r)%nT])
            if D[-1,-1]>best[0]+1e-9:
                i,j,a=nG,nT,[]
                while i and j:
                    if D[i,j]==D[i-1,j]: i-=1
                    elif D[i,j]==D[i,j-1]: j-=1
                    else: a.append((i-1,(j-1+r)%nT)); i-=1;j-=1
                best=(D[-1,-1],a[::-1])
        anchors=[(gs[i],ts[j]) for i,j in best[1]]
        for i,j in best[1]: stats['exact' if gn[i]==tn[j] else 'partial']+=1
    if not anchors:
        if nT>1: stats['none'].append(k)
        # rotate so that shapes line up best
        u=np.linspace(0,1,96,endpoint=False); a=interp(ee(gp),prm(gp,ee),u); b=interp(rotT(tp),prm(tp),u); a=(a-a.mean(0))/a.std(); b=(b-b.mean(0))/b.std()
        s=min(range(96),key=lambda s:((a-np.roll(b,-s,0))**2).sum()); tspos=prm(tp); j=int(np.argmin(np.abs(tspos[:-1]-s/96))); anchors=[(0,j)]
    g2,t2,a2,b2=[],[],[],[]
    for (i,j),(i2,j2) in zip(anchors,anchors[1:]+anchors[:1]):
        gq,gll=cyc(gp,gl,i,i2); tq,tll=cyc(tp,tl,j,j2); x,y,la,lb=zipup(gq,tq,gll,tll)
        g2.append(x[:-1]); t2.append(y[:-1]); a2+=list(la); b2+=list(lb)
    return np.vstack(g2),np.vstack(t2),np.array(a2),np.array(b2)
def extra(k,G,main,coast):
    gp,gl,gs=flat(G); arcs={}
    for n,p in T[k][0]:
        if n!='sea' and (n not in arcs or len(p)>len(arcs[n])): arcs[n]=p
    hit=[i for i,(n,p) in enumerate(G) if n in arcs]
    # an exclave folds onto one continuous stretch of border; if its borders are apart on the poster, use the longest only
    if len(hit)>1 and any(math.dist(arcs[G[i][0]][-1],arcs[G[j][0]][0])>1 or j!=i+1 for i,j in zip(hit,hit[1:])): hit=[max(hit,key=lambda i:len(G[i][1]))]
    if len(hit)==len(G): hit=[]     # wholly landlocked piece: nothing to fold back along, so shrink it to a point
    if hit:
        G=G[hit[0]:]+G[:hit[0]]; hit={i-hit[0] for i in hit}; g2,t2,a2,b2=[],[],[],[]
        path=[arcs[G[i][0]] for i in sorted(hit)]; i=0
        while i<len(G):
            if i in hit: tq=arcs[G[i][0]]; j=i+1; lt=[ix(G[i][0])]*(len(tq)-1)
            else:
                j=i
                while j<len(G) and j not in hit: j+=1
                pv=arcs[G[i-1][0]][-1]; nx=arcs[G[j%len(G)][0]][0]
                tq=np.vstack([q[::-1] for q in path[::-1]]) if j==len(G) and not any(x not in hit for x in range(i)) else np.array([pv,nx]); lt=[0]*(len(tq)-1)
            gq,gll,_=flat(G[i:j]); x,y,la,lb=zipup(gq,tq,gll,lt); g2.append(x[:-1]);t2.append(y[:-1]);a2+=list(la);b2+=list(lb); i=j
        return np.vstack(g2),np.vstack(t2),np.array(a2),np.array(b2)
    c=ee(gp).mean(0); g,t=coast; w=int(np.argmin(((ee(g)-c)**2).sum(1))); gp=gp[:-1]
    return gp,np.repeat(t[w][None],len(gp),0),np.array(gl),np.zeros(len(gl),int)
CONT={'WSM':'O','AUS':'O','MUS':'F','SYC':'F','MDV':'A','CYP':'E','RUS':'A','TUR':'A','GUF':'M','GEO':'A','ARM':'A','AZE':'A','KAZ':'A'}
CL={'Oceania':'O','Asia':'A','Europe':'E','Africa':'F','North America':'M','South America':'M'}
FT=Fitter(S+'/Andika.ttf')
def enc(a,q): 
    v=np.round(np.asarray(a)*q).astype(int); return np.diff(v,axis=0,prepend=np.zeros((1,2),int)).ravel().tolist()
def rle(a,b):
    o=[]
    for x,y in zip(a.tolist(),b.tolist()):
        if o and o[-2:]==[x,y]: o[-3]+=1
        else: o+=[1,x,y]
    return o
# Rim tiles sit in even slots. The poster has Japan, Taiwan and the Philippines at the top; here they sit next to Sri Lanka and the Pacific islands move up to close the gap.
RIM='PLW FSM MHL NRU KIR TUV WSM TON FJI VUT SLB NZL AUS JPN TWN PHL'.split(); OLD='JPN TWN PHL PLW FSM MHL NRU KIR TUV WSM TON FJI VUT SLB NZL AUS'.split()
def spin(P,d): c,s=math.cos(math.radians(d)),math.sin(math.radians(d)); P=np.asarray(P,float); return np.c_[P[:,0]*c-P[:,1]*s,P[:,0]*s+P[:,1]*c]
mid={k:math.degrees(math.atan2(*rotT(flat(T[k][0])[0]).mean(0)[::-1])) for k in OLD}
SPIN={k:mid[OLD[i]]-mid[k] for i,k in enumerate(RIM)}
out=[];npt=0
for k in ALL:
    main=geo[k][0]; Tk=sorted(T[k],key=lambda r:-area(flat(r)[0])); T[k]=Tk; rs=[]
    g,t,a,b=match(k,main[0],Tk[0]); rs.append((g,t,a,b))
    sea=b==0; sel=sea if sea.any() else np.ones(len(b),bool); coast=(g[sel],t[sel])
    holes=main[1:]; th=Tk[1:]
    for h in holes:
        m=[r for r in th if {n for n,_ in r}&{n for n,_ in h}]
        if m: rs.append(match(k,h,m[0])); th=[r for r in th if r is not m[0]]
        else:
            p,l,_=flat(h); p=p[:-1]; w=int(np.argmin(((ee(g)-ee(p).mean(0))**2).sum(1))); rs.append((p,np.repeat(t[w][None],len(p),0),np.array(l),np.zeros(len(l),int)))
    if th: print('unmatched poster hole',k,[[n for n,_ in r] for r in th])
    for n,v in geo[k].items():
        if n: rs.append(extra(k,v[0],None,coast))
    mp=Polygon(ee(flat(main[0])[0]),[ee(flat(h)[0]) for h in main[1:]]).buffer(0)
    if mp.geom_type!='Polygon': mp=max(mp.geoms,key=lambda p:p.area)
    c=polylabel(mp,max(.01,size[k]/60)); name,iso,cont=meta.get(k,('French Guiana','GF','South America'))
    tr=[rotT(flat(r)[0]) for r in Tk]; ring=np.hypot(*tr[0].mean(0))>770; fx=None
    if ring and k not in('GBR',):   # island tiles: text follows the rim
        q=tr[0].mean(0); fx=(math.degrees(math.atan2(q[1],q[0]))+90+90)%180-90
    txt,tx,ty,ta,ts=FT.fit(tr,{'GUF':'French Guiana','BHR':'Bahrain'}.get(k) or LAB[k][0],cap=27 if ring else 100,fixed=fx)
    W=max(map(len,txt.split('\n')))*.6; H=len(txt.split('\n'))*1.1
    # largest font size whose box at c stays inside the country
    f=0
    for _ in range(40):
        nf=f+size[k]/40/ max(1,W/4); bx=Polygon([(c.x+sx*nf*W/2,c.y+sy*nf*H/2) for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1))])
        if bx.intersection(mp).area<.98*bx.area: break
        f=nf
    f=max(f,size[k]/40/max(1,W/4))
    # c back to lon/lat
    P=np.array(flat(main[0])[0]); lo,la=P[:,0].mean(),P[:,1].mean()
    for _ in range(60):
        e=ee([(lo,la)])[0]; J=np.array([(ee([(lo+1e-3,la)])[0]-e)/1e-3,(ee([(lo,la+1e-3)])[0]-e)/1e-3]).T; d=np.linalg.solve(J,[c.x-e[0],c.y-e[1]]); lo+=d[0]*.8; la=max(-89,min(89,la+d[1]*.8))
    if k in SPIN: (tx,ty),=spin([(tx,ty)],SPIN[k]); ta=(ta+SPIN[k]+90)%180-90
    nb=sorted({n for r in Tk for n,_ in r}-{'sea'}); 
    out.append(dict(id=k,name={'GUF':'French Guiana (France)'}.get(k,name),iso='fr' if k=='GUF' else iso.lower(),cont=CONT.get(k) or CL[cont],nb=nb,
        t=txt,tl=[round(tx,1),round(ty,1),round(ta,1),round(ts,2)],gl=[round(lo,4),round(la,4),round(f,3)],
        r=[dict(g=enc(g,1e4),t=enc(spin(rotT(t),SPIN.get(k,0)),20),n=rle(a,b)) for g,t,a,b in rs]))
    npt+=sum(len(r[0]) for r in rs)
# Antarctica: not on the poster, a plain backdrop for the map and globe. Reopen its ring at the map's edge meridian.
q=[p for p in ata.exterior.coords if p[1]>-89.9 and abs(p[0])<179.99]; q=sorted({(round(a,2),round(b,2)):i for i,(a,b) in enumerate(q)}.items(),key=lambda e:e[1]); q=[p for p,_ in q]
i=max(range(len(q)),key=lambda i:abs(q[i][0]-q[i-1][0])); q=q[i:]+q[:i]
if q[0][0]>q[-1][0]: q=q[::-1]
i=next(i for i,p in enumerate(q) if p[0]>LON0-180); q=q[i:]+[(a+360,b) for a,b in q[:i]]
q=[tuple(p) for p in simp([(float(a),float(b)) for a,b in q],.4)]
e0,e1=LON0-179.99,LON0+179.99
q=[(e0,b) for b in range(-90,int(q[0][1]),2)]+q+[(e1,b) for b in range(int(q[-1][1])-1,-91,-2)]
print('countries',len(out),'points',npt,'rings',sum(len(c['r']) for c in out),stats)
json.dump(dict(c=out,ata=enc(q,1e4)),open('docs/data.json','w'),separators=(',',':'),ensure_ascii=False)
