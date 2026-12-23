"""A picture in 256 colours that keeps the app's own: the commonest colours as they are, skipping any too near one already taken (a median cut turned the blue "M5" green).
   python3 tools/small.py <png>   (rewritten in place; left as it is when too many pixels would move)"""
import sys
import numpy as np
from PIL import Image

path = sys.argv[1]
rgb = np.asarray(Image.open(path).convert('RGB'))
key = (rgb[..., 0].astype(np.uint32) << 16) | (rgb[..., 1].astype(np.uint32) << 8) | rgb[..., 2]
found, back, count = np.unique(key.ravel(), return_inverse=True, return_counts=True)
colours = np.stack([found >> 16, (found >> 8) & 255, found & 255], 1).astype(np.int32)
far = np.full(len(found), 1 << 30)  # squared distance to the nearest colour taken
near = np.zeros(len(found), np.int64)
taken = []
while len(taken) < 256 and far.max() > 0:
    # the first ones by how common they are, then where the most is still wrong
    q = int(np.argmax(count * np.minimum(far, 900.0)))
    d = ((colours - colours[q]) ** 2).sum(1)
    closer = d < far
    far[closer] = d[closer]
    near[closer] = len(taken)
    taken.append(colours[q])
off = float(count[far > 24 ** 2].sum() / count.sum())
print(f'{path}: {len(found)} colours, {100 * off:.3f} % of the pixels more than 24 off, the farthest {far.max() ** 0.5:.0f}')
if off < 0.002:
    out = Image.fromarray(near[back].reshape(key.shape).astype(np.uint8), 'P')
    out.putpalette(np.array(taken, np.uint8).ravel().tolist())
    out.save(path, optimize=True)
