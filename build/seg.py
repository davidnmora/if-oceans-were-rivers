"""Poster raster -> label image (0 = sea, i+1 = i-th country in names.LAB)."""
import sys,numpy as np,cv2
from scipy.optimize import linear_sum_assignment
from scipy.ndimage import distance_transform_edt
from names import LAB
im=cv2.imread(sys.argv[1]).astype(int); out=sys.argv[2]
d=im[...,0]-im[...,1]  # blue minus green: sea ~ +67, land ~ -68, ink ~ 0
cls=np.where(d>30,0,np.where((d<-30)&(im[...,1]>172),1,2))
yy,xx=np.mgrid[:2000,:2000]; cls[np.hypot(xx-1000,yy-1003)>845]=0
m,sl,ss,_=cv2.connectedComponentsWithStats((cls==0).astype(np.uint8),connectivity=4)
for i in range(1,m):
    if ss[i][4]<400: cls[sl==i]=2
n,l,st,_=cv2.connectedComponentsWithStats((cls==1).astype(np.uint8),connectivity=4)
big=[i for i in range(1,n) if st[i][4]>300]
keys=list(LAB); pos={i:j for j,i in enumerate(big)}; cost=np.full((len(keys),len(big)),99.)
for a,k in enumerate(keys):
    x,y=int(LAB[k][1]),int(LAB[k][2]); R=45; w=l[y-R:y+R+1,x-R:x+R+1]
    v,u=np.mgrid[-R:R+1,-R:R+1]; dd=np.hypot(u,v)
    for i in np.unique(w):
        if i in pos: cost[a,pos[i]]=np.sort(dd[w==i])[:25].mean()+(st[i][4]<700)*20
a,b=linear_sum_assignment(cost)
L=np.full(cls.shape,-1); L[cls==0]=0
for p,q in zip(a,b):
    L[l==big[q]]=p+1
    if cost[p,q]>32: print('check',keys[p],round(cost[p,q],1),st[big[q]])
print('regions',len(big),'countries',len(keys),'spare',[list(map(int,st[big[j]])) for j in set(range(len(big)))-set(b)])
text=(L==-1)
_,ix=distance_transform_edt(L==-1,return_indices=True); F=L[ix[0],ix[1]]
np.save(out+'/L0.npy',F.copy())
# --- corrections to the poster ---
K={k:i+1 for i,k in enumerate(keys)}
# French Guiana: extend its landing so it borders Suriname as well as Brazil
m=(F==0)&(yy>1370)&(yy<1396)&(xx>1262)&(xx<1345); F[m]=K['GUF']
# trim the sliver where it brushed Uruguay
F[(F==K['GUF'])&(xx>1417)]=0
# Western Sahara: tilt its border with Morocco so it meets Algeria (and Morocco no longer meets Mauritania)
m=(F==K['MAR'])|(F==K['SAH']); F[m]=np.where((yy-1237)>-(xx-969)*1.25,K['SAH'],K['MAR'])[m]
# the Channel link should touch France only, not Belgium or Spain
near=distance_transform_edt(~np.isin(F,[K['BEL'],K['ESP']])); F[(F==K['GBR'])&(near<2.5)]=0
# Bahrain: missing from the poster; put it in the Gulf between Kuwait and Qatar
F[np.hypot(xx-1149,yy-712)<9]=len(keys)+1; keys.append('BHR')
np.save(out+'/L.npy',F); np.save(out+'/ink.npy',cls==2)
rng=np.random.RandomState(1); pal=rng.randint(60,255,(len(keys)+1,3)).astype(np.uint8); pal[0]=[90,40,20]
cv2.imwrite(out+'/L.png',pal[F][::2,::2])
from collections import Counter
c=Counter()
for A,B in((F[:,1:],F[:,:-1]),(F[1:],F[:-1])):
    m=A!=B
    for p,q in zip(A[m],B[m]): c[tuple(sorted((int(p),int(q))))]+=1
import json; json.dump([[('sea' if i==0 else keys[i-1]) for i in k]+[v] for k,v in c.items()],open(out+'/adj.json','w'))
