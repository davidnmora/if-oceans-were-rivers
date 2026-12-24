"""Recover each label's centre, angle and size from the poster by matching rendered text to the ink."""
import sys,json,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import binary_erosion
from names import LAB
S=sys.argv[1]; L=np.load(S+'/L0.npy'); ink=np.load(S+'/ink.npy'); font=ImageFont.truetype(S+'/Andika.ttf',100); out={}
def render(t):
    im=Image.new('L',(1800,420),0); ImageDraw.Draw(im).multiline_text((900,210),t,fill=255,font=font,anchor='mm',align='center',spacing=-34); a=np.array(im)>127
    y,x=np.nonzero(a); return a[y.min():y.max()+1,x.min():x.max()+1],((x.min()+x.max())/2-900,(y.min()+y.max())/2-210)
low=[]
for i,k in enumerate(LAB):
    m=ink&(binary_erosion(L==i+1,iterations=3 if k!='GUF' else 1)); y,x=np.nonzero(m)
    n,l,st,_=cv2.connectedComponentsWithStats(m.astype(np.uint8),connectivity=8)
    P=np.c_[x,y].astype(float); t=LAB[k][0]; src={'NIC':'Nicuragua','DOM':'Dominican\nRepbulic'}.get(k,t); R,off=render(src); best=(0,)
    rs=cv2.resize(R.astype(np.uint8)*255,(160,64),interpolation=cv2.INTER_AREA)>90
    def score(a):
        c,s=np.cos(np.radians(a)),np.sin(np.radians(a)); u=P[:,0]*c+P[:,1]*s; v=-P[:,0]*s+P[:,1]*c
        w,h=np.ptp(u)+1,np.ptp(v)+1; asp=(w/h)/(R.shape[1]/R.shape[0]); 
        g=np.zeros((64,160),np.float32); np.add.at(g,(np.minimum(63,((v-v.min())/h*64).astype(int)),np.minimum(159,((u-u.min())/w*160).astype(int))),1)
        g=cv2.GaussianBlur(g,(5,5),1.2); g=g>g[g>0].mean()*.7; q=(g&rs).sum()/(g|rs).sum()-.35*abs(np.log(asp))
        cu,cv_=(u.min()+u.max()+1)/2,(v.min()+v.max()+1)/2; z=(w/R.shape[1]+h/R.shape[0])/2; cu-=off[0]*z; cv_-=off[1]*z
        return q,a,cu*c-cv_*s,cu*s+cv_*c,z*100
    b=max(score(a) for a in range(-100,101,4)); b=max(score(b[1]+d) for d in np.arange(-4,4.1,.5))
    if b[0]<.3: low.append((k,round(b[0],2),b[1]))
    out[k]=dict(t=t,x=b[2],y=b[3],a=b[1],s=b[4])
print('low',low)
out['MAR'].update(x=988.,y=1202.,a=43.,s=13.); out['SAH'].update(x=992.,y=1240.,a=-52.,s=10.5)
out['GUF'].update(x=954.,y=1378.,a=0.,s=10.); out['BHR']=dict(t='Bahrain',x=1149.,y=712.,a=0.,s=4.2)
json.dump(out,open(S+'/labels.json','w'))
