#!/usr/bin/env bash
# Downloads the Paleo Earth sources into $SRC (default paleo-src) for scripts/build_paleo.py. ~2 GB, mostly Beyer et al. 2020.
set -euo pipefail
SRC=${SRC:-paleo-src}; mkdir -p "$SRC"; cd "$SRC"
get() { [ -s "$2" ] && return 0; code=$(curl -sSL --retry 4 --retry-delay 10 --max-time 3600 -o "$2.part" -w "%{http_code}" "$1"); if [ "$code" != 200 ]; then echo "HTTP $code for $1"; head -c 600 "$2.part"; echo; exit 1; fi; mv -f "$2.part" "$2"; echo "got $2"; }
# NASA Blue Marble Next Generation with topography, August 2004, 21600x10800 (public domain)
get "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/august/world.topo.200408.3x21600x10800.jpg" world.topo.200408.3x21600x10800.jpg
# Spratt & Lisiecki 2016 sea-level stack (NOAA paleo archive)
get "https://www.ncei.noaa.gov/pub/data/paleo/contributions_by_author/spratt2016/spratt2016-noaa.txt" spratt2016-noaa.txt
# Beyer et al. 2020, 0.5 deg biomes 0-120 ka (figshare 12293345)
get "https://ndownloader.figshare.com/files/22659026" LateQuaternary_Environment.nc
# ICE-6G_C (VM5a) 10', 0-26 ka (PMIP4 share): 0-21 ka every 0.5 ka, then 22-26
for k in $(seq 0 0.5 21) 22 23 24 25 26; do k=${k%.0}
  get "https://sharebox.lsce.ipsl.fr/index.php/s/1RSwVf7afj38cmG/download?path=%2F&files=I6_C.VM5a_10min.$k.nc" "I6_C.VM5a_10min.$k.nc"
done
# ETOPO 2022 60 arc-second surface elevation (NOAA NCEI), via NOAA's ERDDAP in 16 blocks of 45 x 90 deg (~60 MB each)
E=https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_60s.nc
# (the grid's outermost points sit just inside +-90 / +-180, and ERDDAP refuses bounds outside the grid: hence 89.99 / 179.99)
for la in -90 -45 0 45; do for lo in -180 -90 0 90; do
  a=$la; b=$((la + 45)); c=$lo; d=$((lo + 90))
  [ "$a" = -90 ] && a=-89.99; [ "$b" = 90 ] && b=89.99; [ "$c" = -180 ] && c=-179.99; [ "$d" = 180 ] && d=179.99
  get "$E?z%5B($a):1:($b)%5D%5B($c):1:($d)%5D" "ETOPO_2022_60s_${la}_${lo}.nc"
done; done
ls -la
