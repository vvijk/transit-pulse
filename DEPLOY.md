# Deploying Transit Pulse

This is the first-ship runbook: a Hetzner VPS running the app under Docker
Compose, with **Caddy** handling HTTPS and the WebSocket proxy, and **Tailscale**
locking down SSH so the box has no public admin ports.

The end state:

```
            internet
               │  :80 / :443 only
        ┌──────▼───────┐
        │   Caddy (web)│  ← serves the Vue build, auto-HTTPS,
        │              │    reverse-proxies /ws ──┐
        └──────────────┘                          │
        ┌──────────────┐                          │
        │ backend (Node)│ ◀────────── :8080 ──────┘  (internal only)
        └──────────────┘
   SSH ── only over Tailscale (no public port 22)
```

---

## 1. Get a domain (required for HTTPS)

Caddy can only issue a certificate for a real hostname, not a bare IP.

- **Recommended:** buy a cheap domain (Porkbun / Cloudflare, ~$5–10/yr) — looks
  professional on a portfolio.
- **Free:** create a `yourname.duckdns.org` hostname at https://www.duckdns.org.

Once you have the VPS IP (step 2), add a DNS **A record** pointing your domain at
it. Verify with `dig +short your.domain` before continuing.

---

## 2. Create the VPS

1. Hetzner Cloud → create a server (the ~€5/mo CX/CAX shared-vCPU tier is fine).
2. Add your SSH public key during creation so you can log in.
3. Note the public IPv4 address; point your domain's A record at it (step 1).

> Heads-up — resources:
>
> - **RAM:** the app loads the national agency/routes/trips tables into memory (a
>   few hundred MB). The much larger `stop_times` lives in **SQLite on disk**, not
>   RAM, so memory stays modest — but watch it after first boot with `docker stats`
>   and size up a step if the smallest plan is tight.
> - **Disk:** the data volume needs **~1.7 GB free** — the ~749 MB GTFS zip plus
>   the ~880 MB `stops.db` built from it on first boot.

---

## 3. Lock down SSH with Tailscale *(do this before closing public SSH!)*

```sh
# On the VPS (logged in over public SSH for now):
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --ssh        # enables Tailscale SSH for this machine
```

- Install Tailscale on your laptop/phone too and join the same tailnet.
- In the Tailscale admin console, make sure SSH is allowed by your ACLs.
- **Verify** you can reach the box over Tailscale *before* removing public SSH:
  `tailscale ssh root@<machine-name>` (or `ssh` to its `100.x` address).

Then close everything except the website with a host firewall:

```sh
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow in on tailscale0   # admin/SSH over the tailnet
sudo ufw allow 80/tcp             # Let's Encrypt challenge + http→https redirect
sudo ufw allow 443/tcp            # the site
sudo ufw enable
```

Now there is **no public SSH port** — you administer the box only via Tailscale,
from anywhere including your phone. (You can also do this with Hetzner's Cloud
Firewall instead of ufw if you prefer.)

---

## 4. Install Docker

```sh
curl -fsSL https://get.docker.com | sh
```

Compose v2 ships with Docker (`docker compose ...`).

---

## 5. Deploy

```sh
# Get the code onto the box (git clone, or scp/rsync it over Tailscale).
cd transit-pulse

cp .env.example .env
nano .env        # fill in DOMAIN, ACME_EMAIL, and both TRAFIKLAB_ keys

docker compose up -d --build
```

> The image is built **on the VPS**, so the native `better-sqlite3` binary matches
> the box automatically. This only needs thought if you ever build the image
> *elsewhere* and push it — then build for the server's CPU arch
> (e.g. `docker buildx build --platform linux/amd64`).

On **first boot** the backend does two one-time steps into the data volume before
it starts serving:

1. downloads the ~749 MB GTFS static dataset (a few minutes), then
2. builds `stops.db` (~880 MB) from it for the stop-list feature (~1 min).

The server only accepts connections once **both** finish, so expect Caddy to
return 502 for a few minutes on the very first deploy — it's not broken. Watch it:

```sh
docker compose logs -f backend
```

You'll see "static loaded: …" then "built data/stops.db in …s". Once that's done
and Caddy has a cert, open `https://your.domain`.

---

## 6. Updating later

```sh
git pull
docker compose up -d --build      # rebuilds changed images, keeps the volumes
```

The GTFS dataset, the built `stops.db`, and TLS certs live in named volumes, so
they survive rebuilds. To force a fresh static dataset, remove the volume:
`docker compose down && docker volume rm transit-pulse_gtfs-data`. That clears
**both** the zip and `stops.db`; the next boot re-downloads and rebuilds them (the
slow first-boot steps run again). Note a new schedule won't pick itself up
otherwise — `stops.db` is only rebuilt when it's absent.

### Refresh the schedule weekly (recommended)

The realtime feeds reference trips by ID, and **Trafiklab rotates trip IDs when
it publishes a new schedule**. As the static dataset ages, more and more
vehicles stop matching it: they lose their line number, delay colour (grey
pins), and stop list. Measured in practice: after ~1 week, roughly half the
realtime trips in a small region no longer matched a week-old dataset.

Automate the volume wipe from the section above with a weekly cron job on the
VPS (`crontab -e`), scheduled at night since the site serves 502s for a few
minutes while the ~749 MB re-download + `stops.db` rebuild run:

```cron
# Mondays 03:30 — refresh the GTFS static dataset (site briefly down)
30 3 * * 1 cd /root/transit-pulse && docker compose down && docker volume rm transit-pulse_gtfs-data && docker compose up -d --build >> /var/log/transit-pulse-refresh.log 2>&1
```

Adjust the path if you cloned the repo elsewhere; the volume name is prefixed
with the compose project (directory) name.

---

## Troubleshooting

- **No cert / site won't load over HTTPS** → DNS A record not pointing at the box
  yet, or ports 80/443 blocked. Check `dig +short your.domain` and `ufw status`.
- **Map loads but no buses** → check `docker compose logs -f backend` for feed
  errors; confirm `TRAFIKLAB_KEY` is valid.
- **Lots of grey pins / vehicles missing their line number and stop list** →
  the static dataset is stale (Trafiklab rotated the trip IDs). Refresh it —
  see "Refresh the schedule weekly" above. (Some grey is normal: not every
  operator publishes delay data for every vehicle.)
- **WebSocket won't connect** → the browser console shows the URL it tried; it
  should be `wss://your.domain/ws`. If it's `ws://localhost`, the build didn't run
  in production mode.
- **Clicking a vehicle shows no stops** → the `stops.db` build likely failed,
  usually from low disk. Check the backend logs for the "built data/stops.db …"
  line; if it's missing, free space (~1.7 GB needed) and restart. The build is
  atomic, so an aborted run leaves no half-DB — it just rebuilds on next boot.
- **Backend crashes on boot with a `better-sqlite3` / native module error** →
  the image was built for a different CPU architecture than the VPS. Rebuild on
  the box (`docker compose up -d --build`) or with the right `--platform`.
