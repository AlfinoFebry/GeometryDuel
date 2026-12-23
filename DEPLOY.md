# Deploy Ink Duel on Ubuntu

Use one game container and the Nginx already serving your other project. The new site is **inkduel.alfino.dev**. Nginx handles HTTPS and [WebSocket upgrades](https://nginx.org/en/docs/http/websocket.html) for `/match`. Docker [publishes the game on loopback](https://docs.docker.com/engine/network/port-publishing/) at `127.0.0.1:4174`. Only TCP 80 and 443 need to be public for the game. Keep your SSH access as it is.

Run each section in order. If a command fails, fix that step before proceeding.

## 1. Upload from Windows

The domain resolved to `172.232.224.187` during setup. Confirm that address in your VPS dashboard before uploading. If it differs, correct the DNS A record and use the correct VPS address below. Any AAAA record must also lead to this server with IPv6 configured in Nginx.

In PowerShell, replace `YOUR_USER` with your normal SSH username. The archive is already built.

```powershell
Set-Location D:\playground\GeometryDuel
$server = 'YOUR_USER@172.232.224.187'
scp .\ink-duel.tar.gz "${server}:~/ink-duel.tar.gz"
ssh $server
```

## 2. Check the VPS

Run these on Ubuntu. This setup assumes Nginx runs as a host service with Ubuntu's `sites-enabled` directory.

```bash
sudo systemctl is-active nginx
sudo nginx -t
sudo docker version
sudo docker compose version
sudo ss -ltn 'sport = :4174'
command -v certbot
```

- Nginx should be active and pass its configuration test. Keep the other project's site enabled.
- If Docker or Compose is missing, follow [Docker's Ubuntu installation guide](https://docs.docker.com/engine/install/ubuntu/) for Docker Engine and the Compose plugin. Keep any working installation used by your other project. The container includes Node.js.
- If port 4174 has a listener, choose another unused port in step 3.
- If Certbot is installed, check `sudo certbot plugins` for `nginx`. Use the existing installation method for plugins. If Certbot is absent, install the Ubuntu packages below.

```bash
sudo apt update
sudo apt install -y certbot python3-certbot-nginx
```

## 3. Start the game

Use a new directory for this first install. If the directory exists, inspect its contents before extracting anything there.

```bash
mkdir ~/ink-duel && cd ~/ink-duel && tar -xzf ~/ink-duel.tar.gz
```

If port 4174 was occupied, run `cp .env.example .env` and `nano .env` here. Set `INK_DUEL_PORT` to an unused port. The Nginx installer detects that port automatically.

```bash
sudo docker compose up -d --build --wait
sudo docker compose ps
backend=$(sudo docker compose port game 4173)
curl -fsS "http://$backend/healthz"
```

Expect a healthy container and `ink-duel ok`. [Compose waits for the health check](https://docs.docker.com/reference/cli/docker/compose/up/). If it fails, run `sudo docker compose logs --tail=80 game`.

## 4. Add the Nginx site once

```bash
sudo bash deploy/enable-nginx.sh
curl -fsS http://inkduel.alfino.dev/healthz
```

Check for `ink-duel ok` before requesting a certificate. The script creates `/etc/nginx/sites-available/inkduel.alfino.dev.conf` and a link in `sites-enabled`. It refuses an existing site for this name, tests the configuration, reloads Nginx and checks routing locally. If that fails, it rolls back the files it created. If the domain already exists, inspect that site before proceeding.

If you see the default page or another project, check the DNS and the enabled site. Keep port 80 reachable from the internet for [Let's Encrypt HTTP validation](https://letsencrypt.org/docs/challenge-types/). Use curl for this step because browsers may force HTTPS on .dev domains.

## 5. Enable HTTPS and test renewal

Use [Certbot's Nginx plugin](https://certbot.eff.org/instructions?ws=nginx&os=snap) for just the new hostname. Supply your email and accept the subscriber agreement if prompted.

```bash
sudo certbot --nginx --redirect -d inkduel.alfino.dev
sudo nginx -t
curl -fsS https://inkduel.alfino.dev/healthz
sudo certbot certificates
sudo certbot renew --cert-name inkduel.alfino.dev --dry-run
systemctl list-timers --all | grep certbot
```

Expect `ink-duel ok` and a successful simulated renewal. If the certificate name has a suffix such as `-0001`, use the name shown by `certbot certificates` for the dry run. For the Ubuntu apt packages, enable the timer with `sudo systemctl enable --now certbot.timer` if it is inactive. Keep the certificate and private key on the VPS. Certbot edits the installed Nginx site, so preserve that copy on updates.

## 6. Verify multiplayer from Windows

In a local PowerShell window in the project directory, run the following. If dependencies are missing, run `npm.cmd ci` first with Node.js 22 or newer.

```powershell
node deploy/check.mjs
```

The check loads the game over HTTPS and pings `wss://inkduel.alfino.dev/match` without joining a match. If the page works but the ping fails, check the `/match` location and the Nginx error log with `sudo tail -n 40 /var/log/nginx/error.log`.

Open [Ink Duel](https://inkduel.alfino.dev) on two devices. Choose **Find match** on both. Choose **Wait for a player** on the first if needed to avoid CPU fallback. Confirm that both players reach the drawing screen and see the same fight. Also open your other site and check it still works.

## Private server stats

For the existing Git checkout on Ubuntu, update between matches. The container will restart. The site’s existing Nginx proxy already covers the new paths.

```bash
cd /opt/GeometryDuel
git pull --ff-only origin main
touch .env
chmod 600 .env
nano .env
```

Add a single line `STATS_PASSWORD=your-unique-password`, replacing the example with a long random value. You can generate one on the VPS with `openssl rand -hex 24`. Preserve other settings in the file. Keep this file private. Only sign in over HTTPS on the public server.

```bash
docker compose up -d --build --wait
curl -fsS https://inkduel.alfino.dev/healthz
```

Visit [the stats dashboard](https://inkduel.alfino.dev/stats). Only the password is required. Blank or missing passwords disable the dashboard. Changing the password requires running Compose up again. Server restarts end all login sessions. Each session expires in eight hours and ten failed logins within one minute trigger a shared cooldown.

Stats start with this build. The database is stored in the [Docker volume](https://docs.docker.com/engine/storage/volumes/) `ink-duel_stats` at `/data/ink-duel.sqlite` inside the container. Rebuilding with the same Compose project preserves it. Avoid `docker compose down -v`, which removes that volume. Back up the volume before moving the game to another VPS.

## Update or stop

Matches live in memory. Update between games because replacing the container disconnects players. For a new build, run these in PowerShell from the project root with the same `$server` value as above.

```powershell
tar.exe -czf ink-duel.tar.gz Dockerfile .dockerignore .env.example compose.yaml package.json package-lock.json server.js public stats deploy DEPLOY.md
scp .\ink-duel.tar.gz "${server}:~/ink-duel.tar.gz"
ssh $server
```

On Ubuntu, update only the game. The archive leaves your local `.env` and the installed Nginx site alone. Skip the Nginx installer and Certbot on routine updates.

```bash
cd ~/ink-duel && tar -xzf ~/ink-duel.tar.gz && sudo docker compose up -d --build --wait
curl -fsS https://inkduel.alfino.dev/healthz
```

For a temporary stop, run `sudo docker compose stop game` in `~/ink-duel`. Start again with `sudo docker compose up -d --wait`. Nginx returns 502 for this hostname while the game is stopped.

To disable the site installed here, verify the link target and remove only that link. The following keeps the site file and certificate for recovery.

```bash
site=/etc/nginx/sites-enabled/inkduel.alfino.dev.conf
if [ "$(readlink "$site")" = /etc/nginx/sites-available/inkduel.alfino.dev.conf ]; then
  sudo unlink "$site" && sudo nginx -t && sudo systemctl reload nginx
fi
cd ~/ink-duel && sudo docker compose down
```

