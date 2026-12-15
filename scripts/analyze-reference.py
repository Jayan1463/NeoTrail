"""Measure captured reference images and retain native AX geometry without inferring internals."""
from pathlib import Path
from collections import Counter
import json
import cv2
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'docs/hikez-reconstruction/evidence/reference'
measurements = []
for path in sorted(root.glob('*.png')):
    if path.name.startswith('startup-'):
        continue
    im = Image.open(path).convert('RGB')
    rgb = np.asarray(im)
    counts = Counter(map(tuple, rgb.reshape(-1, 3).tolist()))
    cream = cv2.inRange(rgb, np.array([252, 242, 222]), np.array([255, 248, 232]))
    contours, _ = cv2.findContours(cream, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    regions = []
    for contour in contours:
        x, y, width, height = cv2.boundingRect(contour)
        if width > 200 and height > 80:
            regions.append({'x': x, 'y': y, 'width': width, 'height': height, 'pixelArea': round(cv2.contourArea(contour))})
    snapshot = path.with_suffix('.json')
    ax = json.loads(snapshot.read_text()) if snapshot.exists() else None
    measurements.append({
        'file': path.name, 'pixels': {'width': im.width, 'height': im.height},
        'dominantColors': [{'hex': '#%02X%02X%02X' % color, 'pixels': count} for color, count in counts.most_common(10)],
        'creamRegionsPixels': regions,
        'nativeGeometry': {'screenWidth': ax['meta']['screenWidth'], 'screenHeight': ax['meta']['screenHeight'], 'reportedPixelRatio': ax['meta']['pixelRatio']} if ax else None,
        'nativeInteractiveBoundsPoints': ax['tappable'] if ax else [],
        'limitations': 'Pixel segmentation groups connected colors, not semantic components. AX and PNG were captured sequentially; transitional AX nodes can differ from settled screenshots.'
    })
(root / 'measurements.json').write_text(json.dumps(measurements, indent=2))
print(f'Measured {len(measurements)} reference states. No animation parameters inferred.')
