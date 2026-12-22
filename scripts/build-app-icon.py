# Draws RhodyFind's app icon: a map pin holding a navigation arrow, standing in a ring on the ground.
# Writes assets/: icon, Android adaptive layers, splash and favicon. Needs Pillow.
#   python scripts/build-app-icon.py
import math
from pathlib import Path
from PIL import Image, ImageDraw
OUT = Path(__file__).resolve().parent.parent / 'assets'
S=3072  # drawn large, scaled down
NAVY=(4,30,66,255); SOFT=(11,45,92,255); BLUE=(104,171,232,255); WHITE=(255,255,255,255)
def pin(d,cx,cy,r,col):
    tip=cy+r*1.95; dist=tip-cy; a=math.acos(r/dist)
    pts=[(cx,tip)]
    a0=math.pi/2-a; a1=math.pi/2+a
    d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=col)
    d.polygon([(cx,tip),(cx+r*math.cos(a0),cy+r*math.sin(a0)),(cx,cy),(cx+r*math.cos(a1),cy+r*math.sin(a1))],fill=col)
    return tip
def arrow(d,cx,cy,r,col):
    ang=math.radians(35)
    base=[(0,-1.0),(0.72,0.80),(0,0.42),(-0.72,0.80)]
    d.polygon([(cx+r*(x*math.cos(ang)-y*math.sin(ang)),cy+r*(x*math.sin(ang)+y*math.cos(ang))) for x,y in base],fill=col)
def art(scale=1.0,mono=False,path=True):
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
    u=S*scale; c=S/2
    cx=c; cy=c-0.154*u; r=0.235*u
    tip=cy+r*1.95
    if path:  # ground ring the pin stands in
        for w,h,col in ((0.30,0.085,BLUE if not mono else WHITE),):
            d.ellipse([c-w*u,tip-h*u,c+w*u,tip+h*u],outline=col,width=int(0.034*u))
        # gap around the pin so it stays readable
        g=Image.new('L',(S,S),0); gd=ImageDraw.Draw(g)
        pin(gd,cx,cy,r+0.035*u,255)
        gd.rectangle([0,int(tip),S,S],fill=0)  # only behind the pin, never the front of the ring
        im.paste((0,0,0,0),(0,0),g); d=ImageDraw.Draw(im)
    pin(d,cx,cy,r,WHITE)
    if mono:
        hole=Image.new('L',(S,S),0); arrow(ImageDraw.Draw(hole),cx,cy+0.004*u,0.150*u,255); im.paste((0,0,0,0),(0,0),hole)
    else: arrow(d,cx,cy+0.004*u,0.150*u,NAVY)
    return im
def bg():
    im=Image.new('RGBA',(S,S),NAVY); g=Image.new('RGBA',(1,S))
    for y in range(S):
        t=y/S; g.putpixel((0,y),tuple(int(SOFT[i]*(1-t)+NAVY[i]*t) for i in range(3))+(255,))
    return g.resize((S,S))
def save(im,name,n,rgb=False):
    im=im.resize((n,n),Image.LANCZOS)
    (im.convert('RGB') if rgb else im).save(OUT / name,optimize=True)
full=bg(); full.alpha_composite(art(1.12)); save(full,'icon.png',1024,True)
save(bg(),'android-icon-background.png',1024,True)
save(art(0.68),'android-icon-foreground.png',1024)
save(art(0.68,mono=True),'android-icon-monochrome.png',1024)
save(art(1.12),'splash-icon.png',1024)
fav=Image.new('RGBA',(S,S),(0,0,0,0)); m=Image.new('L',(S,S),0); ImageDraw.Draw(m).rounded_rectangle([0,0,S-1,S-1],radius=int(S*.22),fill=255)
b=bg(); b.alpha_composite(art(1.25)); fav.paste(b,(0,0),m); save(fav,'favicon.png',96)
