#!/usr/bin/env bash
# First installation only, for Ubuntu with host Nginx.
set -euo pipefail
cd "$(dirname "$0")/.."
domain=inkduel.alfino.dev
file=/etc/nginx/sites-available/$domain.conf
link=/etc/nginx/sites-enabled/$domain.conf

fail() { echo "$1" >&2; exit 1; }
[[ $EUID == 0 ]] || fail "Run sudo bash deploy/enable-nginx.sh"
[[ -d /etc/nginx/sites-available && -d /etc/nginx/sites-enabled ]] ||
    fail "Expected Ubuntu host Nginx with sites-available and sites-enabled."
systemctl is-active --quiet nginx || fail "Host Nginx is not running."
for path in "$file" "$link"; do
    if [[ -e "$path" || -L "$path" ]]; then
        fail "$path already exists. Leaving it untouched. Skip this step for updates."
    fi
done
current=$(nginx -T)
if grep -Fq "$domain" <<< "$current"; then
    fail "Nginx already mentions $domain. Check the existing site before making changes."
fi
backend=$(docker compose port game 4173)
[[ $backend =~ ^127\.0\.0\.1:[0-9]+$ ]] || fail "Unexpected backend address: $backend"
[[ "$(curl --noproxy '*' --max-time 5 -fsS "http://$backend/healthz")" == "ink-duel ok" ]] ||
    fail "Ink Duel is not healthy on $backend. Check docker compose ps and logs."

# Use exclusive creation and only roll back files created in this run.
created=no
enabled=no
reloaded=no
rollback() {
    if [[ $enabled == yes && "$(readlink "$link")" == "$file" ]]; then unlink "$link"; fi
    if [[ $created == yes && -f "$file" ]]; then unlink "$file"; fi
    if [[ $reloaded == yes ]]; then nginx -t && systemctl reload nginx; fi
}
trap rollback EXIT
set -C
umask 022
: > "$file"
created=yes
sed "s/127[.]0[.]0[.]1:4174/$backend/g" "deploy/$domain.conf" >> "$file"
ln -sT "$file" "$link"
enabled=yes
nginx -t
systemctl reload nginx
reloaded=yes
for attempt in 1 2 3 4 5; do
    if [[ "$(curl --noproxy '*' --max-time 4 -fsS --resolve "$domain:80:127.0.0.1" "http://$domain/healthz")" == "ink-duel ok" ]]; then
        trap - EXIT
        echo "Ink Duel is available over HTTP through Nginx. Continue with Certbot."
        exit 0
    fi
    sleep 1
done
fail "Health check through Nginx failed. Rolling back the new site."
