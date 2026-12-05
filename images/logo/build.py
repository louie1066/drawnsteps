import numpy as np, cv2, potrace
from scipy import ndimage as ndi
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
SRC='/home/claude/logos_extract/fixwise/images/logo/lab.npy'
FONT='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
lab=np.load(SRC); h,w=lab.shape
# fill the missing part of the lower arc of the rear S (polygon in lab coords)
z=[(470,440),(530,380),(640,380),(622,426),(560,440),(500,452),(470,452)]
poly=np.round(np.array([(x/3,420+y/3) for x,y in z])).astype(np.int32)
m=np.zeros((h,w),np.uint8);cv2.fillPoly(m,[poly],1)
lab=lab.copy();lab[(m==1)&(lab==0)]=1
S=4
SIG=4.0
def up(mask,sig):
    a=cv2.resize(mask.astype(np.float32),(w*S,h*S),interpolation=cv2.INTER_CUBIC)
    return cv2.GaussianBlur(a,(0,0),S*sig)>0.5
amber=up(lab==2,1.0); teal=up(lab==1,1.0)
teal&=ndi.distance_transform_edt(~amber)>8*S      # clean gap, rear S passes behind
def trace(mask):
    cs,_=cv2.findContours(mask.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    out=[]
    for c in cs:
        if cv2.contourArea(c)<2000: continue
        pts=c[:,0,:].astype(float)/S
        seg=np.hypot(*np.diff(np.vstack([pts,pts[:1]]),axis=0).T); L=np.concatenate([[0],np.cumsum(seg)])
        n=int(L[-1]/2.0)                      # one point every 2 lab px
        t=np.linspace(0,L[-1],n,endpoint=False)
        full=np.vstack([pts,pts[:1]])
        xs=np.interp(t,L,full[:,0]); ys=np.interp(t,L,full[:,1])
        xs=ndi.gaussian_filter1d(xs,SIG,mode='wrap'); ys=ndi.gaussian_filter1d(ys,SIG,mode='wrap')
        P=np.stack([xs,ys],1)
        d=f"M{P[0,0]:.2f} {P[0,1]:.2f}"
        for i in range(n):                      # Catmull-Rom -> cubic Bezier
            p0,p1,p2,p3=P[(i-1)%n],P[i],P[(i+1)%n],P[(i+2)%n]
            c1=p1+(p2-p0)/6; c2=p2-(p3-p1)/6
            d+=f"C{c1[0]:.2f} {c1[1]:.2f} {c2[0]:.2f} {c2[1]:.2f} {p2[0]:.2f} {p2[1]:.2f}"
        out.append(d+"Z")
    return "".join(out)
dT,dA=trace(teal),trace(amber)
# wordmark as outlines (no font needed to display)
f=TTFont(FONT);gs=f.getGlyphSet();cmap=f.getBestCmap();upm=f['head'].unitsPerEm
def word(txt,size):
    sc=size/upm;x=0;ds=[]
    for ch in txt:
        g=cmap[ord(ch)];pen=SVGPathPen(gs)
        gs[g].draw(TransformPen(pen,(sc,0,0,-sc,x,0)));ds.append(pen.getCommands());x+=gs[g].width*sc
    return "".join(ds),x
dW,tw=word("GetStepSure",118)
# layout in lab units: mark at (0,0)-(470,690); text below, centred on the mark
capTop=118*f['OS/2'].sCapHeight/upm
tx=(w-tw)/2; ty=h+30+capTop
P=24
def svg(name,ca,cb,text,withtext):
    if withtext:
        x0=min(0,tx)-P;x1=max(w,tx+tw)+P;y0=-P;y1=ty+118*0.22+P
    else:
        x0=-P;x1=w+P;y0=-P;y1=h+P
    W,H=x1-x0,y1-y0
    body=f'<path fill="{ca}" d="{dT}"/><path fill="{cb}" d="{dA}"/>'
    if withtext: body+=f'<g transform="translate({tx:.2f} {ty:.2f})"><path fill="{text}" d="{dW}"/></g>'
    s=(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.1f} {y0:.1f} {W:.1f} {H:.1f}" role="img" aria-label="GetStepSure logo: two interlocking S shapes">'
       f'{body}</svg>')
    open(name+'.svg','w').write(s);return W,H
T='#3b82f6'
import subprocess
for mode,(ca,cb) in {'dark':('#2dd4bf','#fbbf24'),'light':('#0f766e','#c2410c')}.items():
    for withtext in (True,False):
        n=f'logo-{mode}-mode'+('' if withtext else '-no-text')
        W,H=svg(n,ca,cb,T,withtext)
        tw_px=2160 if withtext else 1000
        subprocess.run(['rsvg-convert','-w',str(tw_px),n+'.svg','-o',n+'.png'],check=True)
        print(n,round(W),round(H))
