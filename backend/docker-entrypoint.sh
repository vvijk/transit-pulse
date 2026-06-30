#!/bin/sh
# On first boot the static GTFS dataset (~749 MB) won't exist yet — download it
# into the mounted data volume. On later boots the file is already there, so the
# download script just skips it and we start straight away.
set -e

if [ ! -f /app/data/sweden.zip ]; then
  echo "Static GTFS data missing — downloading (this can take a few minutes)…"
  npm run static:download
fi

# On first boot the app also builds data/stops.db (~880 MB) from the zip — a
# one-time step logged at startup. Together with the zip the data volume needs
# ~1.7 GB free.
echo "Starting Transit Pulse backend…"
exec npm run start
