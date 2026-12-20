#!/usr/bin/env bash
# Installs the nightly pgBackRest backup, the 15-minute WAL archive check and the weekly restore test on the host.
# Run after the stanza exists (docs/operations/restore.md); rerunning it updates the scripts and units in place.
set -euo pipefail

(( EUID == 0 )) || { printf '%s\n' 'Run as root' >&2; exit 1; }
repository_root=$(CDPATH='' cd -- "$(dirname -- "$0")/../../.." && pwd)
restore_test_secrets=/var/lib/brawltome-secrets/pgbackrest-restore-test.conf

for command in awk docker flock install mktemp python3 systemctl; do
  command -v "$command" >/dev/null || { printf 'Required command is unavailable: %s\n' "$command" >&2; exit 1; }
done
[[ -r $restore_test_secrets ]] || { printf '%s\n' "$restore_test_secrets is unreadable" >&2; exit 1; }
[[ $(stat -c '%u:%g %a' "$restore_test_secrets") == '70:70 400' ]] || {
  printf '%s\n' "$restore_test_secrets must be owned by 70:70 with mode 400" >&2
  exit 1
}

install -d -m 0755 /usr/local/libexec
install -d -m 0700 /var/lib/brawltome-restore-test
install -d -m 0755 /srv/brawltome-observability/backup-integrity
install -m 0755 "$repository_root/infra/app/backups/pgbackrest-exec.sh" /usr/local/bin/brawltome-pgbackrest
install -m 0755 "$repository_root/infra/app/backups/pgbackrest-monitor.sh" /usr/local/libexec/brawltome-pgbackrest-monitor
install -m 0755 "$repository_root/infra/app/backups/pgbackrest-restore-test.sh" \
  /usr/local/libexec/brawltome-pgbackrest-restore-test
for unit in backup monitor restore-test; do
  install -m 0644 "$repository_root/infra/app/backups/systemd/brawltome-pgbackrest-$unit.service" /etc/systemd/system/
  install -m 0644 "$repository_root/infra/app/backups/systemd/brawltome-pgbackrest-$unit.timer" /etc/systemd/system/
done
systemctl daemon-reload
systemctl enable --now brawltome-pgbackrest-backup.timer brawltome-pgbackrest-monitor.timer \
  brawltome-pgbackrest-restore-test.timer
printf '%s\n' 'BrawlTome pgBackRest timers installed.'
