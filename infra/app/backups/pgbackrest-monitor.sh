#!/usr/bin/env bash
# Runs every 15 minutes. `pgbackrest check` proves WAL still reaches R2: it switches to a new WAL file and waits until
# the repository has it. `pgbackrest info` says when the latest full backup finished. Both go to node-exporter's
# textfile directory for the PostgresWalArchiveFailing and PostgresBackupStale alerts.
set -euo pipefail

PGBACKREST_EXEC=${PGBACKREST_EXEC:-/usr/local/bin/brawltome-pgbackrest}
PGBACKREST_METRICS_FILE=${PGBACKREST_METRICS_FILE:-/srv/brawltome-observability/backup-integrity/brawltome-pgbackrest.prom}
metrics_dir=${PGBACKREST_METRICS_FILE%/*}

# <metric>: prints the value the previous run published, or 0
previous() {
  if [[ ! -r $PGBACKREST_METRICS_FILE ]]; then
    printf '0\n'
    return
  fi

  awk -v name="$1" '$1 == name { value = $2 } END { print (value ~ /^[0-9]+$/ ? value : 0) }' "$PGBACKREST_METRICS_FILE"
}

# reads `pgbackrest info --output=json` and prints the latest full backup's stop time, database size and repository
# size, then the number of the newest WAL file in the repository
summarize_info() {
  python3 -c '
import json, sys

stanza = next(stanza for stanza in json.load(sys.stdin) if stanza["name"] == "brawltome")
full_backups = [backup for backup in stanza.get("backup", []) if backup["type"] == "full"]
latest = max(full_backups, key=lambda backup: backup["timestamp"]["stop"], default=None)
newest_wal = max((archive["max"] for archive in stanza.get("archive", []) if archive.get("max")), default=None)

# a WAL file name is timeline, log and segment in hex; a log holds 256 segments of the default 16 MiB
wal_segment = int(newest_wal[8:16], 16) * 256 + int(newest_wal[16:24], 16) if newest_wal else 0

if latest is None:
    print(0, 0, 0, wal_segment)
else:
    print(latest["timestamp"]["stop"], latest["info"]["size"], latest["info"]["repository"]["size"], wal_segment)
'
}

write_metrics() {
  local temporary

  temporary=$(mktemp "$metrics_dir/.pgbackrest.XXXXXX")
  chmod 0644 "$temporary"
  cat >"$temporary" <<METRICS
# HELP brawltome_pgbackrest_check_ok Whether the latest pgbackrest check passed, so WAL reaches the repository in R2.
# TYPE brawltome_pgbackrest_check_ok gauge
brawltome_pgbackrest_check_ok $check_ok
# HELP brawltome_pgbackrest_check_last_success_timestamp_seconds Unix time of the latest passing pgbackrest check.
# TYPE brawltome_pgbackrest_check_last_success_timestamp_seconds gauge
brawltome_pgbackrest_check_last_success_timestamp_seconds $last_check_success
# HELP brawltome_pgbackrest_full_backup_last_stop_timestamp_seconds Unix time the latest full backup in the repository finished, 0 when there is none.
# TYPE brawltome_pgbackrest_full_backup_last_stop_timestamp_seconds gauge
brawltome_pgbackrest_full_backup_last_stop_timestamp_seconds $backup_stop
# HELP brawltome_pgbackrest_full_backup_database_bytes Size of the database the latest full backup copied.
# TYPE brawltome_pgbackrest_full_backup_database_bytes gauge
brawltome_pgbackrest_full_backup_database_bytes $backup_database_bytes
# HELP brawltome_pgbackrest_full_backup_repository_bytes Size of the latest full backup in the repository, compressed.
# TYPE brawltome_pgbackrest_full_backup_repository_bytes gauge
brawltome_pgbackrest_full_backup_repository_bytes $backup_repository_bytes
# HELP brawltome_pgbackrest_archive_max_wal_segment Number of the newest WAL file in the repository.
# TYPE brawltome_pgbackrest_archive_max_wal_segment gauge
brawltome_pgbackrest_archive_max_wal_segment $archive_max_segment
METRICS
  mv "$temporary" "$PGBACKREST_METRICS_FILE"
}

[[ -d $metrics_dir && -w $metrics_dir ]] || {
  printf '%s\n' "pgBackRest metrics directory $metrics_dir is not writable" >&2
  exit 1
}

last_check_success=$(previous brawltome_pgbackrest_check_last_success_timestamp_seconds)
backup_stop=$(previous brawltome_pgbackrest_full_backup_last_stop_timestamp_seconds)
backup_database_bytes=$(previous brawltome_pgbackrest_full_backup_database_bytes)
backup_repository_bytes=$(previous brawltome_pgbackrest_full_backup_repository_bytes)
archive_max_segment=$(previous brawltome_pgbackrest_archive_max_wal_segment)

check_ok=0
if "$PGBACKREST_EXEC" check; then
  check_ok=1
  last_check_success=$(date -u +%s)
fi

# when the repository cannot be read, the previous backup time stays, so the backup alerts keep counting its age
info_ok=0
if info=$("$PGBACKREST_EXEC" --output=json info) && summary=$(summarize_info <<<"$info"); then
  read -r backup_stop backup_database_bytes backup_repository_bytes archive_max_segment <<<"$summary"
  info_ok=1
else
  printf '%s\n' 'pgbackrest info failed or did not describe the brawltome stanza' >&2
fi

write_metrics

if (( check_ok == 0 || info_ok == 0 )); then
  exit 1
fi
