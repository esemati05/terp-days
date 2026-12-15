# Download UMD Facilities Management's public campus GIS layers (services9.arcgis.com) as GeoJSON, paging through results.
import json, sys, urllib.request, urllib.parse, os
B = 'https://services9.arcgis.com/1rOwFRpAwrxe0rBl/arcgis/rest/services'
LAYERS = {
  'buildings': 'CampusMapDefault_NoInsite/FeatureServer/0', 'construction': 'CampusMapDefault_NoInsite/FeatureServer/3',
  'aoi': 'CampusMapDefault_NoInsite/FeatureServer/2', 'parking': 'CampusMapDefault_NoInsite/FeatureServer/1',
  'bldg_above': 'Maryland_Day_Basemap_2024_041724/FeatureServer/12', 'bldg_below': 'Maryland_Day_Basemap_2024_041724/FeatureServer/21',
  'pavement': 'MarylandDayBasemapTest/FeatureServer/16', 'water': 'MarylandDayBasemapTest/FeatureServer/17',
  'athletic': 'MarylandDayBasemapTest/FeatureServer/13', 'cultural': 'MarylandDayBasemapTest/FeatureServer/10',
  'roads': 'MarylandDayBasemapTest/FeatureServer/7', 'testudo': 'CampusReference/FeatureServer/11',
  'plants': 'CampusPlantInventory/FeatureServer/0', 'canopy': 'CampusPlantInventory/FeatureServer/1',
  'gardens': 'CampusGardens/FeatureServer/1', 'shuttle_routes': 'Transportation/FeatureServer/14', 'shuttle_stops': 'Transportation/FeatureServer/6',
  'bikeways': 'Transportation/FeatureServer/20', 'scooter_parking': 'Transportation/FeatureServer/3', 'bikeracks': 'Transportation/FeatureServer/0',
}
def get(url):
    with urllib.request.urlopen(url, timeout=60) as r: return json.load(r)
for name, path in LAYERS.items():
    feats, off = [], 0
    while True:
        q = urllib.parse.urlencode({'where': '1=1', 'outFields': '*', 'outSR': 4326, 'f': 'geojson', 'resultOffset': off, 'resultRecordCount': 1000, 'returnGeometry': 'true'})
        try: d = get(f'{B}/{path}/query?{q}')
        except Exception as e: print(name, 'ERR', e); break
        fs = d.get('features', []); feats += fs; off += len(fs)
        if not fs or not d.get('properties', {}).get('exceededTransferLimit') and len(fs) < 1000: break
    json.dump({'type': 'FeatureCollection', 'features': feats}, open(f'{name}.geojson', 'w'))
    keys = list(feats[0]['properties'].keys())[:30] if feats else []
    print(f'{name}: {len(feats)} features; fields: {keys}')
