#!/bin/sh
# On first boot the static GTFS dataset (~749 MB) won't exist yet — download it
# into the mounted data volume. On later boots the file is already there, so the
# download script just skips it and we start straight away.
set -e

if [ ! -f /app/data/sweden.zip ]; then
  echo "Static GTFS data missing — downloading (this can take a few minutes)…"
  npm run static:download
fi

echo "Starting Transit Pulse backend…"
exec npm run start
