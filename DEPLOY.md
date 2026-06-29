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

> Heads-up: this app loads the **whole national** GTFS static dataset into memory.
> If RAM is tight on the smallest plan, size up one step or watch memory after
> first boot (`docker stats`).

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

On **first boot** the backend downloads the ~749 MB static dataset into a volume —
that takes a few minutes. Watch it:

```sh
docker compose logs -f backend
```

Once you see "static loaded: …" and Caddy has a cert, open `https://your.domain`.

---

## 6. Updating later

```sh
git pull
docker compose up -d --build      # rebuilds changed images, keeps the volumes
```

The GTFS dataset and TLS certs live in named volumes, so they survive rebuilds.
To force a fresh static dataset, remove the volume:
`docker compose down && docker volume rm transit-pulse_gtfs-data`.

---

## Troubleshooting

- **No cert / site won't load over HTTPS** → DNS A record not pointing at the box
  yet, or ports 80/443 blocked. Check `dig +short your.domain` and `ufw status`.
- **Map loads but no buses** → check `docker compose logs -f backend` for feed
  errors; confirm `TRAFIKLAB_KEY` is valid.
- **WebSocket won't connect** → the browser console shows the URL it tried; it
  should be `wss://your.domain/ws`. If it's `ws://localhost`, the build didn't run
  in production mode.
