# Putting ClinicFlow online

ClinicFlow runs as one program with one database file. A small Linux server (1 GB of memory is a sensible start) with a permanent disk is enough. Hosts that erase the disk on every deploy will not work.

You need a domain name pointing at the server, Node.js 22 or newer, and [Caddy](https://caddyserver.com), which provides HTTPS automatically.

## 1. Install

As root, create a user that can't log in, then copy the project to `/opt/clinicflow`:

```bash
useradd --system --create-home --home-dir /var/lib/clinicflow --shell /usr/sbin/nologin clinicflow
cd /opt/clinicflow
npm ci
npm run build
```

Create `/opt/clinicflow/.env`:

```
PUBLIC_URL=https://clinic.example
DATA_DIR=/var/lib/clinicflow/data
TRUST_PROXY=true
```

## 2. Keep it running

`/etc/systemd/system/clinicflow.service`:

```ini
[Unit]
Description=ClinicFlow
After=network.target

[Service]
User=clinicflow
WorkingDirectory=/opt/clinicflow
ExecStart=/usr/bin/node scripts/start.mjs
Restart=always
UMask=0077
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/clinicflow

[Install]
WantedBy=multi-user.target
```

```bash
systemctl enable --now clinicflow
```

## 3. HTTPS

`/etc/caddy/Caddyfile`, then `systemctl reload caddy`:

```
clinic.example {
  reverse_proxy 127.0.0.1:8787
}
```

Allow only ports 80, 443 and SSH through the firewall.

## 4. Backups

Run this every night, for example from cron, and copy the result to a **different** machine. Backups contain patient data, so store them encrypted.

```bash
cd /opt/clinicflow && sudo -u clinicflow npm run backup
```

To restore, stop ClinicFlow, delete `clinicflow.db-wal` and `clinicflow.db-shm` from the data folder, replace `clinicflow.db` with the backup, and start it again. Practise this once before you depend on it.

## 5. After it's online

- Create your clinic, then set `ALLOW_SIGNUP=false` and restart if nobody else should register.
- To update: back up, replace the files, run `npm ci && npm run build`, then `systemctl restart clinicflow`.
