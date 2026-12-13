#!/usr/bin/env bash
# Opens a window with a QR code pointing to the karaoke-server on this host's LAN IP.
set -euo pipefail
cd "$(dirname "$0")"

# LAN IP: source address of the default route (ignores docker bridges).
ip=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n1)
[ -n "$ip" ] || { echo "Could not determine local IP" >&2; exit 1; }

# Host port: published port of the karaoke-server service in docker-compose.yml.
port=$(awk '
  /^  [A-Za-z0-9_-]+:/ { svc = ($1 == "karaoke-server:") }
  svc && /^    ports:/ { inports = 1; next }
  svc && inports && /^      - / { gsub(/["'"'"' -]/, ""); split($0, p, ":"); print (length(p) >= 3 ? p[2] : p[1]); exit }
  inports && !/^      - / { inports = 0 }
' docker-compose.yml)
[ -n "$port" ] || { echo "Could not find karaoke-server port in docker-compose.yml" >&2; exit 1; }

url="http://$ip:$port"
echo "$url"

# No QR tool needed on the host: generate the PNG with qrencode inside an alpine-based container.
png=$(mktemp --suffix=.png)
trap 'rm -f "$png"' EXIT
docker run --rm node:18-alpine sh -c "apk add -q --no-progress libqrencode-tools >&2 && qrencode -s 12 -m 4 -t PNG -o - '$url'" > "$png"

# Show it in a GTK window; the QR scales (crisp, aspect kept) to fill the window on resize.
python3 - "$png" "Join karaoke: $url" <<'PY'
import sys, gi
gi.require_version("Gtk", "3.0")
from gi.repository import Gtk, GdkPixbuf
import cairo

pix = GdkPixbuf.Pixbuf.new_from_file(sys.argv[1])
win = Gtk.Window(title=sys.argv[2])
win.set_default_size(500, 500)
area = Gtk.DrawingArea()
win.add(area)

def draw(widget, cr):
    w, h = widget.get_allocated_width(), widget.get_allocated_height()
    cr.set_source_rgb(1, 1, 1)
    cr.paint()
    size = min(w, h)
    scale = size / pix.get_width()
    cr.translate((w - size) / 2, (h - size) / 2)
    cr.scale(scale, scale)
    Gdk_set = __import__("gi.repository.Gdk", fromlist=["Gdk"])
    Gdk_set.cairo_set_source_pixbuf(cr, pix, 0, 0)
    cr.get_source().set_filter(cairo.FILTER_NEAREST)
    cr.paint()

area.connect("draw", draw)
win.connect("destroy", Gtk.main_quit)
win.show_all()
Gtk.main()
PY
