"""Shared helper: cached Natural Earth downloads."""
import os, urllib.request

CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".cache")
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"

def ne(name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name + ".geojson")
    if not os.path.exists(path):
        urllib.request.urlretrieve(NE + name + ".geojson", path)
    return path
