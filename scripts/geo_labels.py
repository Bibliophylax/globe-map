"""Shared helpers: label chords and the colour palette."""
from shapely.geometry import LineString

# bold, slightly muted pigments (documentary-map look)
PALETTE = ["#c0392b", "#2980b9", "#e6b422", "#27ae60", "#8e44ad", "#e67e22", "#16a085", "#c2185b",
           "#3949ab", "#8d8d1f", "#6d4c41", "#00838f", "#d35400", "#2e7d32", "#1565c0", "#ad1457",
           "#f39c12", "#6a1b9a", "#b71c1c", "#00695c", "#827717", "#4e342e", "#455a64", "#ef5350"]

def _span(geom, line):
    """(min, max, covered length) of the pieces where `line` crosses `geom`, along the line's axis."""
    cut = geom.intersection(line)
    xs, cov = [], 0.0
    for s in getattr(cut, "geoms", [cut]):
        if s.is_empty or s.geom_type != "LineString":
            continue
        b = s.bounds
        xs += [b[0], b[2]] if line.bounds[0] != line.bounds[2] else [b[1], b[3]]
        cov += s.length
    return (min(xs), max(xs), cov) if xs else None

def chord(geom):
    """Widest, most central horizontal span of a (multi)polygon -> (lon, lat, width_deg, height_deg).
    The span may bridge gaps (straits, islands) as long as >= 40% of it is covered, like a painted map label."""
    minx, miny, maxx, maxy = geom.bounds
    best = None
    for i in range(1, 10):
        t = i / 10
        y = miny + (maxy - miny) * t
        sp = _span(geom, LineString([(minx - 1, y), (maxx + 1, y)]))
        if not sp or sp[1] - sp[0] <= 0 or sp[2] / (sp[1] - sp[0]) < 0.4:
            continue
        score = (sp[1] - sp[0]) * (sp[2] / (sp[1] - sp[0])) ** 0.5 * (1 - 0.5 * abs(2 * t - 1))
        if best is None or score > best[0]:
            best = (score, sp, y)
    if best is None:
        c = geom.representative_point()
        return round(c.x, 2), round(c.y, 2), 1.0, 1.0
    _, (x0, x1, _c), y = best
    cx = (x0 + x1) / 2
    v = _span(geom, LineString([(cx, miny - 1), (cx, maxy + 1)]))
    h = (v[1] - v[0]) if v and v[1] > v[0] else (maxy - miny) * 0.5
    return round(cx, 2), round(y, 2), round(x1 - x0, 2), round(min(h, maxy - miny), 2)
