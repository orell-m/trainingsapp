"""Bereitet die Übungszeichnungen auf und schreibt sie nach public/exercises/.

Quellen (beide CC BY-SA 4.0), fixiert auf einen Commit:
  ek-<Nummer>  https://github.com/everkinetic/data
  wg-<Name>    https://github.com/bryllim/workout-guide (baut auf Everkinetic auf)

Zuordnung Übung → Zeichnung: scripts/exercise-images.json (von Hand am Bild geprüft).
Änderungen an den Originalen: auf die Figur zugeschnitten, einheitliche Strichstärke, nur Linien auf
transparentem Grund. Je Zeichnung entstehen <key>-1.webp, <key>-2.webp und <key>-t.webp (Listenbild).

Braucht curl, rsvg-convert (brew install librsvg) und: pip install pillow numpy scipy
  python3 scripts/build-exercise-images.py
"""
import io, json, os, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/exercises'
CACHE = Path(os.environ.get('IMAGE_CACHE') or Path(tempfile.gettempdir()) / 'trainingsapp-zeichnungen')
RAW = 'https://raw.githubusercontent.com'
EK = f'{RAW}/everkinetic/data/446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6/dist/svg'
WG = f'{RAW}/bryllim/workout-guide/aac599224bb9780305239607ef98540b7e0ce389/packages/workout-guide/assets'

SIZE = (900, 600)  # Detailansicht (3:2)
STROKE = 5.0
THUMB = 132  # 44 px bei dreifacher Auflösung
THUMB_STROKE = 2.3
RENDER = 1200  # Arbeitsauflösung (längste Seite)

config = json.loads((ROOT / 'scripts/exercise-images.json').read_text())


def load(key, frame):
    """Zeichnung als Linienmaske (True = Strich) in Arbeitsauflösung."""
    kind, name = key.split('-', 1)
    url = f'{EK}/{name}-{"relaxation" if frame == 1 else "tension"}.svg' if kind == 'ek' else f'{WG}/{name}/frame-{frame}.svg'
    file = CACHE / f'{key}-{frame}.svg'
    if not file.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        subprocess.run(['curl', '-sfL', '--retry', '3', '--max-time', '60', '-o', file, url], check=True)
    png = subprocess.run(
        ['rsvg-convert', '-w', str(RENDER), '-h', str(RENDER), '--keep-aspect-ratio', file], check=True, capture_output=True
    ).stdout
    img = Image.open(io.BytesIO(png)).convert('RGBA')
    if kind == 'wg':  # weisse Linien auf transparentem Grund
        ink = np.asarray(img)[..., 3] > 127
        ink = ndi.binary_closing(np.pad(ink, 8), iterations=3)[8:-8, 8:-8]  # hohl nachgezeichnete Linien füllen
    else:  # dunkle Linien auf weisser Fläche
        white = Image.new('RGBA', img.size, 'white')
        white.alpha_composite(img)
        ink = np.asarray(white.convert('L')) < 140
    # Einzelne Pixelreste entfernen
    labels, _ = ndi.label(ink, np.ones((3, 3)))
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    return (sizes > 50)[labels]


def bbox(ink):
    ys, xs = np.flatnonzero(ink.any(1)), np.flatnonzero(ink.any(0))
    return xs[0], ys[0], xs[-1] + 1, ys[-1] + 1


def draw(ink, center, scale, size, stroke):
    """Ausschnitt um `center`, skaliert auf `size`, Strichstärke auf `stroke` Zielpixel gebracht."""
    # Nur den Bereich der Figur rechnen (mit Rand für breitere Linien).
    x0, y0, x1, y1 = bbox(ink)
    m = 24
    ink = np.pad(ink[y0:y1, x0:x1], m)
    center = (center[0] - x0 + m, center[1] - y0 + m)
    dist = ndi.distance_transform_edt(ink) - ndi.distance_transform_edt(~ink)
    edge = ink & ~ndi.binary_erosion(ink)
    width = 2 * ink.sum() / edge.sum()
    grow = max((stroke / scale - width) / 2, -0.12 * width)
    alpha = np.clip(dist + grow + 0.5, 0, 1)
    w, h = size[0] / scale, size[1] / scale
    pad = int(max(w, h)) + 2
    x, y = center[0] - w / 2 + pad, center[1] - h / 2 + pad
    img = Image.fromarray((np.pad(alpha, pad) * 255).astype('uint8'))
    img = img.resize(size, Image.LANCZOS, box=(x, y, x + w, y + h))
    # 16 Stufen genügen für glatte Kanten und halten die Dateien klein.
    a = (np.round(np.asarray(img) / 17) * 17).astype('uint8')
    rgba = np.zeros((*a.shape, 4), 'uint8')
    rgba[..., 3] = a
    return Image.fromarray(rgba)


def build(key):
    kind = key[:2]
    numbers = config['frames'].get(key) or ([1, 2] if kind == 'ek' else [1, 3])
    frames = [load(key, n) for n in numbers]
    # Alle Positionen gleich zuschneiden, damit die Figur beim Wechsel nicht springt.
    b = np.array([bbox(f) for f in frames])
    x0, y0, x1, y1 = b[:, 0].min(), b[:, 1].min(), b[:, 2].max(), b[:, 3].max()
    scale = min(SIZE[0] * 0.92 / (x1 - x0), SIZE[1] * 0.92 / (y1 - y0))
    for i, f in enumerate(frames, 1):
        draw(f, ((x0 + x1) / 2, (y0 + y1) / 2), scale, SIZE, STROKE).save(OUT / f'{key}-{i}.webp', lossless=True, method=6)
    # Listenbild: eine Position, möglichst gross in den runden Ausschnitt gesetzt.
    t = config['thumbFrame'].get(key, 2 if kind == 'ek' else 1)
    f = frames[min(t, len(frames)) - 1]
    ys, xs = np.nonzero(f & ~ndi.binary_erosion(f))
    xs, ys = (np.stack([xs, ys], 1)[ConvexHull(np.stack([xs, ys], 1)).vertices]).T.astype(float)
    c = np.array([(xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2])
    for step in np.geomspace(0.2, 0.001, 200):  # kleinster umschliessender Kreis
        far = np.argmax((xs - c[0]) ** 2 + (ys - c[1]) ** 2)
        c += (np.array([xs[far], ys[far]]) - c) * step
    r = np.sqrt(((xs - c[0]) ** 2 + (ys - c[1]) ** 2).max())
    draw(f, c, THUMB * 0.47 / r, (THUMB, THUMB), THUMB_STROKE).save(OUT / f'{key}-t.webp', lossless=True, method=6)
    return key, len(frames)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    keys = sorted(set(config['exercises'].values()))
    only = sys.argv[1:]
    with ProcessPoolExecutor(max(1, (os.cpu_count() or 2) - 2)) as pool:
        counts = dict(pool.map(build, [k for k in keys if not only or k in only]))
    if not only:
        for old in OUT.glob('*.webp'):
            if old.stem.rsplit('-', 1)[0] not in counts:
                old.unlink()
        index = {i: [k, counts[k]] for i, k in config['exercises'].items()}
        body = ',\n'.join(f'  {json.dumps(i)}: {json.dumps(v)}' for i, v in index.items())
        (ROOT / 'src/data/exerciseImages.generated.json').write_text('{\n' + body + '\n}\n')
    print(f'{len(counts)} Zeichnungen, {sum(p.stat().st_size for p in OUT.glob("*.webp")) / 1e6:.1f} MB')
