"""Extract roads, paths, tagged barriers and protected polygons from a local India PBF.

Usage: python scripts/extract-osm-region.py input.osm.pbf output.json south west north east
Requires osmium 4.4.0. Use a file-backed location index for the national extract.
"""
import json
import sys
import osmium as o

source, output = sys.argv[1:3]
south, west, north, east = map(float,sys.argv[3:])
roads = set("path footway steps track bridleway pedestrian residential service unclassified living_street tertiary secondary primary tertiary_link secondary_link primary_link cycleway".split())
fields = set("name highway access foot motor_vehicle motorcycle bicycle surface tracktype bridge tunnel ford oneway oneway:foot access:conditional foot:conditional area".split())
network, barriers, zones = [],set(),[]
geo = o.geom.GeoJSONFactory()
items = o.FileProcessor(source).with_locations('sparse_file_array').with_areas()
items = items.with_filter(o.filter.KeyFilter('highway','barrier','access','foot','boundary','leisure','landuse','ford'))
for obj in items:
    if obj.is_node():
        if not (south<=obj.location.lat<=north and west<=obj.location.lon<=east):
            continue
        t=obj.tags
        if t.get('access') in ('private','no','permit','restricted') or t.get('foot') in ('no','private','permit','restricted') or t.get('barrier') in ('wall','fence','retaining_wall') or t.get('ford','no')!='no':
            barriers.add(obj.id)
    elif obj.is_way():
        if len(obj.nodes)<2 or obj.tags.get('highway') not in roads or obj.tags.get('area')=='yes':
            continue
        a=obj.nodes[0]
        if not a.location.valid() or not (south-.2<=a.lat<=north+.2 and west-.2<=a.lon<=east+.2):
            continue
        if not all(n.location.valid() for n in obj.nodes):
            continue
        points=[[n.ref,n.lon,n.lat] for n in obj.nodes]
        if any(west<=x<=east and south<=y<=north for _,x,y in points):
            network.append([obj.id,{k:v for k,v in obj.tags if k in fields},points])
    elif obj.is_area():
        t=obj.tags
        if t.get('boundary') not in ('protected_area','national_park') and t.get('leisure')!='nature_reserve' and t.get('landuse')!='military':
            continue
        shape=json.loads(geo.create_multipolygon(obj))
        for polygon in shape['coordinates']:
            xs,ys=zip(*polygon[0])
            if min(xs)<=east and max(xs)>=west and min(ys)<=north and max(ys)>=south:
                zones.append([t.get('name:en') or t.get('name') or 'Protected area',t.get('landuse')=='military' or t.get('access') in ('no','private','restricted','permit') or t.get('foot') in ('private','no'),polygon])
print(len(network),'ways',len(barriers),'blocked nodes',len(zones),'areas')
with open(output,'w') as f:
    json.dump(dict(bounds=[south,west,north,east],ways=network,barriers=sorted(barriers),zones=zones),f,separators=(',',':'))
