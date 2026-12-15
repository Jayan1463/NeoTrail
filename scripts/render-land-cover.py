"""Render the regional class grid at its full prepared resolution for MapKit."""
from pathlib import Path
from PIL import Image
raw = Path('assets/terrain/n11e076-classes.cover').read_bytes()
image = Image.frombytes('L', (3600, 3600), raw)
colors = {10:(39,101,54,100),20:(109,135,59,65),30:(168,172,80,45),40:(190,170,85,40),50:(120,110,100,40),60:(161,126,86,55),80:(32,130,200,150),90:(60,160,160,100)}
channels = [image.point([colors.get(value,(100,100,100,30))[channel] for value in range(256)]) for channel in range(4)]
Image.merge('RGBA',channels).save('assets/terrain/n11e076-landcover.png',optimize=True)
