"""Packs open geodata around plac Chrobrego into public/data: city.dat (one gzipped binary) and ground.png (paving mask).

    python export.py <out dir>      run in a folder that holds the inputs below

Local metres: x east, y up from 318.5 m above sea level, z south, from E 503200 N 217240 (EPSG:2180).
bld.pkl      parse_lod2.py, from the GUGiK package "Modele 3D budynkow", LoD2, district 2461
dtm.tif      GUGiK NMT GRID1 through WCS, coverage DTM_PL-KRON86-NH_TIFF, E 502700 to 503900, N 216600 to 217800, 1 m
far_h.npy    dem.py, from Terrain Tiles
osm.json     Overpass, square.overpassql
roads.json   Overpass, roads.overpassql
aerial.json  Overpass, ways 47307266 (gondola to Szyndzielnia) and 627416396 (ski slope on Debowiec), "out geom"
bsc5.gz      Yale Bright Star Catalogue 5, bsc5.dat.gz
"""
import pickle,json,math,gzip,struct,sys
import numpy as np
import rasterio
from pyproj import Transformer
from scipy.ndimage import map_coordinates,gaussian_filter
from shapely.geometry import Polygon,LineString,Point
from PIL import Image,ImageDraw
E0,N0,H0=503200.0,217240.0,318.5
OUT=sys.argv[1]
t=Transformer.from_crs(4326,2180,always_xy=True)
def loc(lon,lat):
    x,y=t.transform(lon,lat); return x-E0,-(y-N0)
arr={}
# --- near city: LoD2 polygons within 600 m, castle left out (it is modelled by hand)
b=pickle.load(open('bld.pkl','rb'))
R=600
pm=[];vx=[];homes=[];nb=0;rm=[];rx=[]
castle=Point(6,76)
for o in b:
    ap=np.array([p for k,r in o['polys'] for ring in r for p in ring])
    if len(ap)==0: continue
    c=ap.mean(0); x,z=c[0]-E0,-(c[1]-N0)
    d=math.hypot(x,z)
    if d>=R:
        if abs(x)<8000 and abs(z)<8000: homes.append((x,ap[:,2].max()-H0,z))
        continue
    g=[r[0] for k,r in o['polys'] if k=='G']
    if any(Polygon([(p[0]-E0,-(p[1]-N0)) for p in ring]).buffer(0).contains(castle) for ring in g):
        # of the castle keep only the surveyed roof below the tower; walls, tower and turret are modelled in castle.ts
        for k,rings in o['polys']:
            q=rings[0][:-1] if rings[0][0]==rings[0][-1] else rings[0]
            y=max(p[2] for p in q)-H0
            if k!='R' or y>27.5 or Polygon([p[:2] for p in q]).area<4 or Point(q[0][0]-E0,-(q[0][1]-N0)).distance(Point(23,60))<3 and y<26.3 and Polygon([p[:2] for p in q]).area<8: continue
            rm.append(len(q)); rx+=[(round((p[0]-E0)*50),round((p[2]-H0)*50),round(-(p[1]-N0)*50)) for p in q]
        continue
    far=d>330
    for k,rings in o['polys']:
        if k=='G': continue
        ring=rings[0][:-1] if rings[0][0]==rings[0][-1] else rings[0]
        if len(ring)<3 or len(ring)>60: continue
        P=np.array(ring)
        if k=='W' and P[:,2].max()-P[:,2].min()<0.4: continue
        pm.append((nb,(0 if k=='R' else 1)|(len(ring)<<1)))
        for p in ring: vx.append((round((p[0]-E0)*50),round((p[2]-H0)*50),round(-(p[1]-N0)*50)))
    nb+=1
print('near buildings',nb,'polys',len(pm),'verts',len(vx),'homes',len(homes))
arr['poly']=np.array(pm,np.uint16); arr['vert']=np.array(vx,np.int16)
arr['rpoly']=np.array(rm,np.uint16); arr['rvert']=np.array(rx,np.int16); print('castle roof',len(rm),'polys')
rng=np.random.default_rng(7)
homes=np.array(homes)
hd=np.hypot(homes[:,0],homes[:,2]); keep=rng.random(len(homes))<np.clip(1.3-hd/9000,0.25,1)
homes=homes[keep]; print('homes kept',len(homes))
arr['homes']=np.stack([homes[:,0]*4,homes[:,1]*10,homes[:,2]*4],1).round().astype(np.int16)
# --- terrain 2 m grid, +-320 m
d=rasterio.open('dtm.tif'); a=d.read(1)
n=321; g=np.linspace(-320,320,n)
X,Z=np.meshgrid(g,g)
col=(X+E0-502700)-0.5; row=(217800-(N0-Z))-0.5
h=map_coordinates(gaussian_filter(a,0.7),[row,col],order=1)-H0
arr['terr']=(h*100).round().astype(np.int16)
# --- mountains 160 m grid, +-24 km
fh=np.load('far_h.npy'); arr['far']=((fh-H0)*10).round().astype(np.int16); fn=fh.shape[0]
def farh(x,z):
    return map_coordinates(fh-H0,[np.atleast_1d((z+24000)/48000*(fn-1)),np.atleast_1d((x+24000)/48000*(fn-1))],order=1)
# --- street lights along the real street network
pts=[]
W={'motorway':2,'trunk':2,'primary':2,'secondary':2,'tertiary':1,'motorway_link':1,'primary_link':1,'trunk_link':1,'pedestrian':1}
for e in json.load(open('roads.json'))['elements']:
    P=[loc(q['lon'],q['lat']) for q in e['geometry']]
    L=LineString(P); w=W.get(e['tags']['highway'],0); st={2:30,1:34,0:42}[w]
    s=rng.random()*st
    while s<L.length:
        q=L.interpolate(s); s+=st
        if max(abs(q.x),abs(q.y))<7900 and math.hypot(q.x,q.y)>300: pts.append((q.x,q.y,w))
P=np.array(pts); y=farh(P[:,0],P[:,1])+8
print('street lights',len(P))
arr['street']=np.stack([P[:,0]*4,y*10,P[:,1]*4,P[:,2]],1).round().astype(np.int16)
# --- gondola and ski slope
line=[]
for e in json.load(open('aerial.json'))['elements']:
    if e['id'] in(47307266,): 
        L=LineString([loc(q['lon'],q['lat']) for q in e['geometry']])
        for s in np.arange(0,L.length,38): q=L.interpolate(s); line.append((q.x,farh(q.x,q.y)[0]+14,q.y,0))
    if e['id'] in(627416396,):
        L=LineString([loc(q['lon'],q['lat']) for q in e['geometry']])
        for s in np.arange(0,L.length,26): q=L.interpolate(s); line.append((q.x,farh(q.x,q.y)[0]+10,q.y,1))
line=np.array(line); print('mountain lights',len(line))
arr['lift']=np.stack([line[:,0]*2,line[:,1]*10,line[:,2]*2,line[:,3]],1).round().astype(np.int16)
# --- stars to magnitude 5
S=[]
for ln in gzip.open('bsc5.gz','rt',encoding='latin1'):
    try:
        ra=(int(ln[75:77])+int(ln[77:79])/60+float(ln[79:83])/3600)*15
        de=(int(ln[84:86])+int(ln[86:88])/60+int(ln[88:90])/3600)*(-1 if ln[83]=='-' else 1); m=float(ln[102:107])
    except ValueError: continue
    try: bv=float(ln[109:114])
    except ValueError: bv=0.3
    if m<5.0 and de>-42: S.append((ra*180,de*300,m*100,bv*100))
print('stars',len(S)); 
S=np.array(S).round(); S[:,0]-=32400  # ra stored as (deg-180)*180
arr['stars']=S.astype(np.int16)
# --- lamps and trees near the square from OSM
osm=json.load(open('osm.json'))['elements']
lam=[];tre=[]
for e in osm:
    if e['type']!='node': continue
    x,z=loc(e['lon'],e['lat']); tg=e.get('tags',{})
    if tg.get('highway')=='street_lamp': lam.append((x,z))
    if tg.get('natural')=='tree': tre.append((x,z))
arr['lamps']=(np.array(lam)*20).round().astype(np.int16); arr['trees']=(np.array(tre)*20).round().astype(np.int16)
print('lamps',[(round(a),round(b)) for a,b in lam]); print('trees',[(round(a),round(b)) for a,b in tre if math.hypot(a,b)<110])
# --- ground mask 1024 px = +-256 m : R asphalt, G paving, B grass
SS=4096; k=SS/512
im=[Image.new('L',(SS,SS),0) for _ in range(3)]; dr=[ImageDraw.Draw(i) for i in im]
px=lambda P:[((x+256)*k,(z+256)*k) for x,z in P]
def poly(i,P,v=255): dr[i].polygon(px(P),fill=v)
def stroke(i,P,w,v=255):
    q=px(P); dr[i].line(q,fill=v,width=max(1,int(w*k)),joint='curve')
    for p in q: r=w*k/2; dr[i].ellipse([p[0]-r,p[1]-r,p[0]+r,p[1]+r],fill=v)
ways=[e for e in osm if e['type']=='way' and 'geometry' in e]
G=lambda e:[loc(q['lon'],q['lat']) for q in e['geometry']]
for e in ways:
    tg=e.get('tags',{})
    if tg.get('landuse') in('grass','meadow','flowerbed','recreation_ground','forest') or tg.get('leisure') in('park','pitch','playground','garden') or tg.get('natural') in('wood','scrub','grassland'): poly(2,G(e))
for e in ways:
    tg=e.get('tags',{}); hw=tg.get('highway')
    if tg.get('place')=='square' or (hw=='pedestrian' and (tg.get('area')=='yes')): poly(1,G(e)); poly(2,G(e),0)
    elif hw in('footway','pedestrian','living_street','steps','path'): stroke(1,G(e),{'pedestrian':7,'living_street':5.5}.get(hw,2.6))
for e in ways:
    tg=e.get('tags',{}); hw=tg.get('highway')
    if hw in('secondary','tertiary','residential','unclassified','service','primary'):
        ln=float(tg.get('lanes',0) or 0); w=ln*3.1 if ln else {'secondary':7,'tertiary':7,'residential':5.5,'service':3.6}.get(hw,6)
        stroke(0,G(e),max(w,3.2))
    if tg.get('area:highway') in('secondary','residential'): poly(0,G(e))
m=Image.merge('RGB',[i.resize((1024,1024),Image.LANCZOS) for i in im]); m.save(OUT+'/ground.png',optimize=True)
# --- container
hdr={};blob=b''
for kk,v in arr.items():
    while len(blob)%4: blob+=b'\0'
    hdr[kk]=[v.dtype.name,len(blob),int(v.size),list(v.shape)]; blob+=v.astype(v.dtype.newbyteorder('<')).tobytes()
hj=json.dumps(hdr).encode(); hj+=b' '*((4-len(hj)%4)%4)
raw=b'BB24'+struct.pack('<I',len(hj))+hj+blob
gz=gzip.compress(raw,9); open(OUT+'/city.dat','wb').write(gz)
print('raw',len(raw),'gz',len(gz),{k:v[3] for k,v in hdr.items()})
