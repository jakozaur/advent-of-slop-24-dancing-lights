"""Reads the CityGML files of the LoD2 package (lod2x/Modele_3D/*.gml) into bld.pkl: roof, wall and ground polygons of every building."""
import glob,sys,pickle,re
from lxml import etree
NS={'b':'http://www.opengis.net/citygml/building/2.0','g':'http://www.opengis.net/gml','c':'http://www.opengis.net/citygml/2.0','gen':'http://www.opengis.net/citygml/generics/2.0'}
B='{%s}'%NS['b']; G='{%s}'%NS['g']; C='{%s}'%NS['c']
out=[]
for f in sorted(glob.glob('lod2x/Modele_3D/*.gml')):
    n=0
    for ev,el in etree.iterparse(f,tag=C+'cityObjectMember',huge_tree=True):
        for b in el.iter(B+'Building'):
            polys=[]
            for kind,tag in(('R','RoofSurface'),('W','WallSurface'),('G','GroundSurface')):
                for s in b.iter(B+tag):
                    for p in s.iter(G+'Polygon'):
                        rings=[]
                        for lr in p.iter(G+'LinearRing'):
                            pts=[tuple(map(float,x.text.split())) for x in lr.findall(G+'pos')]
                            if not pts:
                                pl=lr.find(G+'posList')
                                v=list(map(float,pl.text.split())); pts=list(zip(v[0::3],v[1::3],v[2::3]))
                            rings.append(pts)
                        polys.append((kind,rings))
            rt=b.find(B+'roofType')
            out.append({'id':b.get(G+'id'),'roof':rt.text if rt is not None else None,'polys':polys}); n+=1
        el.clear()
        while el.getprevious() is not None: del el.getparent()[0]
    print(f,n,flush=True)
pickle.dump(out,open('bld.pkl','wb'))
print(len(out))
