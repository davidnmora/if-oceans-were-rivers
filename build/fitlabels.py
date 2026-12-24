"""Fit labels into the poster's countries once it is turned north-up: largest text that fits, preferring level text."""
import math,re,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import distance_transform_edt
PITCH,BASE,CAP,DESC=.89,.415,.76,.22      # line pitch, baseline below anchor, ascender, descender (em)
def variants(t):
    w=re.sub(r'\n',' ',t.replace('-\n','-')); parts=re.findall(r'[^ -]+-?',w); n=len(parts); out={t,w}
    join=lambda p:re.sub(r'- ','-',' '.join(p))
    for i in range(1,n):
        out.add(join(parts[:i])+'\n'+join(parts[i:]))
        for j in range(i+1,n): out.add('\n'.join(join(p) for p in(parts[:i],parts[i:j],parts[j:])))
    return sorted(out)
class Fitter:
    def __init__(s,ttf): s.f=ImageFont.truetype(ttf,100)
    def box(s,t):
        L=t.split('\n'); d=DESC if re.search('[gjpqyç,]',L[-1]) else 0      # -> width, height, offset of the ink's middle from the anchor
        return max(s.f.getlength(l) for l in L)/100+.16,CAP+d+.1+PITCH*(len(L)-1),BASE+(d-CAP)/2
    def fit(s,rings,text,cap=105,fixed=None):
        """rings: outer then holes (north-up units). -> text,x,y,angle,size"""
        O=rings[0]; c=(O.min(0)+O.max(0))/2; best=None
        for a in ([fixed] if fixed is not None else range(-90,91,10)):
            r=math.radians(a); R=np.array([[math.cos(r),math.sin(r)],[-math.sin(r),math.cos(r)]]); Q=[(p-c)@R.T for p in rings]
            lo,hi=Q[0].min(0),Q[0].max(0); z=min(max(130/max(hi-lo),16/min(np.ptp(O,0))),700/max(hi-lo)); sh=tuple(int(v) for v in np.ceil((hi-lo)*z)+3)[::-1]
            m=np.zeros(sh,np.uint8); px=lambda p:np.round(((p-lo)*z+1)*16).astype(np.int32)
            cv2.fillPoly(m,[px(Q[0])],1,shift=4)
            for h in Q[1:]: cv2.fillPoly(m,[px(h)],0,shift=4)
            I=np.pad(np.cumsum(np.cumsum(1-m.astype(int),0),1),((1,0),(1,0)))
            def ok(w,h):
                w,h=int(w)+2,int(h)+2
                if w>m.shape[1] or h>m.shape[0]: return None
                k=(I[h:,w:]-I[:-h,w:]-I[h:,:-w]+I[:-h,:-w])==0; return k if k.any() else None
            for t in variants(text):
                bw,bh,off=s.box(t); p,q=0,min(cap*1.12,400)
                for _ in range(9):
                    n=(p+q)/2
                    if ok(bw*n*z,bh*n*z) is not None: p=n
                    else: q=n
                size=min(cap,p*.88); score=size*(1-.5*abs(a)/90)*(1-.09*t.count('\n'))
                if p>0 and (best is None or score>best[0]+1e-6):
                    w,h=bw*size*z,bh*size*z; k=ok(w,h)
                    if k is None: continue
                    d=distance_transform_edt(np.pad(k,1))[1:-1,1:-1]; y,x=np.unravel_index(d.argmax(),d.shape)
                    v=R.T@(np.array([x+w/2,y+h/2])/z+lo-[0,off*size])+c; best=(score,t,float(v[0]),float(v[1]),a,size)
        return best[1:]
