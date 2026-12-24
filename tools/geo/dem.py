"""Samples Terrain Tiles (AWS Open Data) to a 160 m grid, 24 km each way from the square: far_h.npy. Prints summits and the southern horizon as a check."""
import math,io,urllib.request
import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import map_coordinates
Z=11
t=Transformer.from_crs(2180,4326,always_xy=True)
E0,N0=503200.0,217240.0
R=24000; n=300
xs=np.linspace(-R,R,n); ys=np.linspace(R,-R,n)
X,Y=np.meshgrid(xs,ys)
lon,lat=t.transform(X+E0,Y+N0)
N=2**Z
px=(lon+180)/360*N*256; py=(1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*N*256
x0,x1=int(px.min()//256),int(px.max()//256); y0,y1=int(py.min()//256),int(py.max()//256)
print('tiles',x0,x1,y0,y1)
mos=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
for ty in range(y0,y1+1):
    for tx in range(x0,x1+1):
        u=f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png'
        im=np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(u,timeout=60).read())).convert('RGB')).astype(np.float32)
        mos[(ty-y0)*256:(ty-y0+1)*256,(tx-x0)*256:(tx-x0+1)*256]=im[...,0]*256+im[...,1]+im[...,2]/256-32768
h=map_coordinates(mos,[py-y0*256-0.5,px-x0*256-0.5],order=1,mode='nearest')
np.save('far_h.npy',h.astype(np.float32)); print(h.shape,h.min(),h.max())
def at(x,y): return h[int(round((R-y)/(2*R)*(n-1))),int(round((x+R)/(2*R)*(n-1)))]
for nme,x,y in [('Szyndzielnia',-3423,-7170),('Klimczok',-3539,-9237),('Skrzyczne',-993,-15327),('Magurka',6339,-6517),('Kozia Gora',-1638,-5035),('Debowiec',-2480,-4391),('plaza',0,0)]: print(nme,at(x,y))
# horizon profile from the plaza at 20 m above ground
az=np.arange(90,271,5)
for a in az:
    best=(-9,0)
    for d in np.arange(1500,24000,150):
        x=d*math.sin(math.radians(a)); y=d*math.cos(math.radians(a))
        if abs(x)<R and abs(y)<R:
            e=math.degrees(math.atan2(at(x,y)-338-d*d/12742000*0.87,d)); best=max(best,(e,d))
    print(a,'%.1f deg @%.1f km'%(best[0],best[1]/1000),end=' | ')
