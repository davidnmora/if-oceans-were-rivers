"""Label image -> clean vector rings. Every shared border is fitted once (lines + circular arcs) and reused by both sides."""
import numpy as np, math
from collections import defaultdict
def edges(L):
    H,W=L.shape; adj=defaultdict(dict)
    for y,x in zip(*np.nonzero(L[:,1:]!=L[:,:-1])):   # vertical edge at x+1, from y to y+1
        a,b=(int(x)+1,int(y)),(int(x)+1,int(y)+1); adj[a][b]=adj[b][a]=(int(L[y,x]),int(L[y,x+1]))
    for y,x in zip(*np.nonzero(L[1:]!=L[:-1])):
        a,b=(int(x),int(y)+1),(int(x)+1,int(y)+1); adj[a][b]=adj[b][a]=(int(L[y,x]),int(L[y+1,x]))
    return adj
def chains(L):
    adj=edges(L); nodes={p for p,n in adj.items() if len(n)>2 or len({tuple(sorted(v)) for v in n.values()})>1}
    used=set(); out=[]
    def walk(p,q):
        ch=[p,q]; used.add(frozenset((p,q)))
        while ch[-1] not in nodes and ch[-1]!=p:
            n=[r for r in adj[ch[-1]] if r!=ch[-2]][0]; used.add(frozenset((ch[-1],n))); ch.append(n)
        return ch
    for p in list(nodes)+list(adj):
        for q in list(adj[p]):
            if frozenset((p,q)) not in used: out.append((walk(p,q),tuple(sorted(adj[p][q]))))
    return out
def prim(P):
    """best line / circular arc through the end points of P -> (max err, sq err, bulge)"""
    a,b=P[0],P[-1]; d=b-a; c=np.hypot(*d)
    if c<1e-6: return 1e9,1e9,0
    u=(P-a)@d/c-c/2; v=(P-a)@np.array([-d[1],d[0]])/c
    if len(P)<5 or np.abs(v).max()<.75: return np.abs(v).max(),(v**2).sum(),0
    # circle centre (0,k), r^2=k^2+c^2/4 : u^2+v^2-2kv-c^2/4=0
    A=2*v; B=u*u+v*v-c*c/4; k=(A@B)/(A@A); r=math.hypot(k,c/2); e=np.hypot(u,v-k)-r
    big=v[len(v)//2] if np.abs(v).max()>c*.25 else -k   # major or minor arc
    return np.abs(e).max(),(e**2).sum(),(k,big)
CX,CY,RAD=999.4,1006.5,[751.5,783,834.5]
def snap(P):
    """pull coast points onto the poster's exact rivers (straight) and circles"""
    P=np.array(P,float); x,y=P.T
    for v,a,b in ((868,1085,1760),(895.5,1085,1760),(1363.5,320,1670),(1391.5,340,1650)):
        m=(np.abs(y-v)<2.3)&(x>a)&(x<b); P[m,1]=v
    for v,a,b in ((942,960,1364),(969,945,1364)):
        m=(np.abs(x-v)<2.3)&(y>a)&(y<b); P[m,0]=v
    d=P-[CX,CY]; r=np.hypot(*d.T)
    for R in RAD:
        m=np.abs(r-R)<2.8; P[m]=[CX,CY]+d[m]*(R/r[m])[:,None]
    return P
def fit(P,tol):
    P=np.asarray(P,float); n=len(P)
    # smooth stair-steps: midpoints of the lattice edges, end points kept
    Q=np.vstack([P[:1],(P[1:]+P[:-1])/2,P[-1:]]); Q=np.vstack([Q[:1],Q[3:-3] if n>14 else Q[1:-1],Q[-1:]]); n=len(Q)
    cut=[0]
    while cut[-1]<n-1:
        i=cut[-1]; lo=i+1; step=8
        while True:
            j=min(i+step,n-1)
            if prim(Q[i:j+1])[0]<=tol: lo=j
            if j==n-1 or (j>lo+40): break
            step+=max(4,step//6)
        for j in range(min(lo+12,n-1),lo,-1):
            if prim(Q[i:j+1])[0]<=tol: lo=j;break
        cut.append(lo)
    if len(cut)>2 and cut[-1]-cut[-2]<4: cut.pop(-2)
    for _ in range(4):
        for m in range(1,len(cut)-1):
            best=min(range(max(cut[m-1]+2,cut[m]-14),min(cut[m+1]-1,cut[m]+15)),key=lambda j:prim(Q[cut[m-1]:j+1])[1]+prim(Q[j:cut[m+1]+1])[1],default=cut[m]); cut[m]=best
    out=[Q[0]]
    for i,j in zip(cut,cut[1:]):
        a,b=Q[i],Q[j]; e,_,g=prim(Q[i:j+1]); d=b-a; c=np.hypot(*d)
        if g==0:
            N=max(1,int(c/14)); out+= [a+d*t/N for t in range(1,N+1)]
        else:
            k,big=g; r=math.hypot(k,c/2); t0=math.atan2(-k,-c/2); t1=math.atan2(-k,c/2)
            s=t1-t0
            # pick the direction that passes on the side of the data
            for cand in (s,s-2*math.pi,s+2*math.pi):
                if abs(cand)<2*math.pi and (k+r*math.sin(t0+cand/2))*big>0: s=cand;break
            N=max(2,int(abs(s)*r/7)); ex=d/c; ey=np.array([-ex[1],ex[0]]); m=(a+b)/2
            out+=[m+ex*r*math.cos(t0+s*t/N)+ey*(k+r*math.sin(t0+s*t/N)) for t in range(1,N)]+[b]
    return np.array(out)
def fit_closed(P):
    P=np.asarray(P[:-1],float); M=(P+np.roll(P,-1,0))/2
    A=np.c_[2*M,np.ones(len(M))]; s=np.linalg.lstsq(A,(M**2).sum(1),rcond=None)[0]; r=math.sqrt(s[2]+s[0]**2+s[1]**2)
    if np.abs(np.hypot(*(M-s[:2]).T)-r).max()<1.3:
        N=max(24,int(2*math.pi*r/6)); t=-np.arange(N+1)*2*math.pi/N
        o=np.c_[s[0]+r*np.cos(t),s[1]+r*np.sin(t)]; o[-1]=o[0]
        ar=lambda Z:np.sum(Z[:-1,0]*Z[1:,1]-Z[1:,0]*Z[:-1,1])
        return o if ar(o)*ar(np.vstack([P,P[:1]]))>0 else o[::-1]
    d=P-[CX,CY]; r=np.hypot(*d.T)
    if r.min()>775:   # a free-standing tile of the island ring: exact annular sector
        t=np.arctan2(d[:,1],d[:,0]); c=np.arctan2(np.sin(t).mean(),np.cos(t).mean()); t=(t-c+math.pi)%(2*math.pi)-math.pi
        e=(r>790)&(r<827); a,b=np.median(t[e&(t<0)])+c,np.median(t[e&(t>0)])+c
        arc=lambda R,p,q,n:[(CX+R*math.cos(p+(q-p)*i/n),CY+R*math.sin(p+(q-p)*i/n)) for i in range(n+1)]
        o=np.array(arc(834.5,a,b,14)+arc(783,b,a,14)+arc(834.5,a,a,1)[:1])
        ar=lambda Z:np.sum(Z[:-1,0]*Z[1:,1]-Z[1:,0]*Z[:-1,1])
        return o if ar(o)*ar(np.vstack([P,P[:1]]))>0 else o[::-1]
    i=np.argmax(((P-P.mean(0))**2).sum(1)); P=np.roll(P,-i,0); return fit(np.vstack([P,P[:1]]),1.1)
def rings(L,ids):
    """-> {label:[ [ (neighbour, pts Nx2) ... ] , ...]} rings, positively oriented (area>0 in y-down coords) for outers, negative for holes"""
    ch=[]; 
    CH=chains(L); sea={c[i] for c,lab in CH if lab[0]==0 for i in (0,-1)}
    # slide each junction onto the smooth curve through its two best-aligned branches
    at=defaultdict(list); move={}
    for c,_ in CH:
        if c[0]!=c[-1]: at[c[0]].append(c); at[c[-1]].append(c[::-1])
    mid=lambda c:(np.array(c[:-1],float)+np.array(c[1:],float))/2
    for nd,cs in at.items():
        if len(cs)!=3 or (nd in sea and np.hypot(*(snap([nd])[0]-nd))>1e-6): continue
        best=(.62,None)
        for i in range(3):
            A,B=[mid(cs[j]) for j in range(3) if j!=i]
            A,B=[Z[4:44] if len(Z)>60 else Z[4:max(5,len(Z)-5)] for Z in (A,B)]
            if len(A)<9 or len(B)<9: continue
            Z=np.vstack([A[::-1],B]); a,b=Z[0],Z[-1]; c=np.hypot(*(b-a))
            if c<.8*np.hypot(*np.diff(Z[::4],axis=0).T).sum()*.8: continue
            e,_,g=prim(Z)
            if e<1.05 and (r:=e*.55)<best[0]:
                ex=(b-a)/c; ey=np.array([-ex[1],ex[0]]); m=(a+b)/2; u=(np.array(nd)-m)@ex; v=(np.array(nd)-m)@ey
                if g==0: v2=0;u2=u
                else:
                    k=g[0]; R=math.hypot(k,c/2); h=math.hypot(u,v-k); u2=u*R/h; v2=k+(v-k)*R/h
                q=m+ex*u2+ey*v2
                if np.hypot(*(q-nd))<2.5: best=(r,q)
        if best[1] is not None: move[nd]=best[1]
    for c,lab in CH:
        if lab[0]==0: q=snap(c)
        else:
            q=np.array(c,float)
            for i in (0,-1):
                if c[i] in sea: q[i]=snap([c[i]])[0]
        if c[0]!=c[-1]:
            for i in (0,-1):
                if c[i] in move: q[i]=move[c[i]]
        ch.append(((fit_closed(q) if c[0]==c[-1] else fit(q,1.1)),lab,c[0],c[-1],c))
    by=defaultdict(list)
    for i,(p,lab,a,b,c) in enumerate(ch):
        for me,ot in (lab,lab[::-1]):
            if me==0: continue
            # orientation: keep 'me' on the left-hand consistently
            (x0,y0),(x1,y1)=c[0],c[1]; dx,dy=x1-x0,y1-y0
            # pixel on the right side (y-down) of direction (dx,dy) 
            px,py=((x0,min(y0,y1)) if dy<0 else (x0-1,y0)) if dx==0 else ((min(x0,x1),y0) if dx>0 else (min(x0,x1),y0-1))
            right=int(L[py,px]); by[me].append((p,a,b,ot) if right==me else (p[::-1],b,a,ot))
    out={}
    for me,segs in by.items():
        st=defaultdict(list); R=[]
        for s in segs: st[s[1]].append(s)
        left=list(segs)
        while left:
            s=left.pop(0); r=[s]; st[s[1]].remove(s)
            while r[-1][2]!=r[0][1]:
                n=st[r[-1][2]].pop(0); left=[q for q in left if q is not n]; r.append(n)
            R.append([(ids[q[3]],q[0]) for q in r])
        out[ids[me]]=R
    return out
