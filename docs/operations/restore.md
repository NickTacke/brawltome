# Backups and restores

PostgreSQL is backed up with [pgBackRest](https://pgbackrest.org) to the `brawltome-pgbackrest` R2 bucket:

- a full backup every night at 04:30 UTC (`brawltome-pgbackrest-backup.timer`)
- every WAL file as PostgreSQL finishes it, and at least every 5 minutes (`archive_command` in the `Dockerfile`)
- a restore test every Sunday at 02:00 UTC, which restores the latest backup into a throwaway container and checks it
  (`brawltome-pgbackrest-restore-test.timer`)

R2 keeps enough backups and WAL to restore to any moment of the last seven days. Everything in the bucket is encrypted
with a passphrase. The passphrase is in Nick's 1Password as **BrawlTome pgBackRest**. Without it nobody can read the
backups, so it must never live only on the server.

The alerts are PostgresWalArchiveFailing, PostgresBackupStale and PostgresRestoreTestFailed in
[alerts.md](alerts.md).

## Where the pieces are

| What | Where |
| --- | --- |
| pgBackRest settings | `infra/app/postgres/pgbackrest.conf`, baked into the postgres image |
| WAL and checkpoint settings | the postgres `CMD` in the `Dockerfile` |
| R2 key with write access, and the passphrase | `/var/lib/brawltome-secrets/pgbackrest-repo.conf`, mounted into postgres by `infra/app/compose.yml` |
| R2 key with read access only, and the passphrase | `/var/lib/brawltome-secrets/pgbackrest-restore-test.conf`, for the restore test and for restores |
| Timers and their scripts | `infra/app/backups/`, installed with `install-pgbackrest.sh` |
| Restore test scratch space | `/var/lib/brawltome-restore-test` on the host disk, empty between runs |

`brawltome-pgbackrest <command>` runs pgBackRest inside the running postgres container, for example
`brawltome-pgbackrest info` to list the backups.

All commands below run as root on the server (`ssh dokploy`), from `infra/app` in Dokploy's checkout of the repo:

```sh
app=compose-program-virtual-microchip-uqxbrw
cd /etc/dokploy/compose/$app/code/infra/app
```

## Restore the database

A restore replaces the database. The current data stays on the PostgreSQL filesystem until you delete it.

1. Stop the services that write, then PostgreSQL. Rolling deploys change the app containers' names, so find them by
   their compose labels:

   ```sh
   writers=$(for service in api web site operations-worker; do
     docker ps -q --filter "label=com.docker.compose.project=$app" --filter "label=com.docker.compose.service=$service"
   done)
   docker stop $writers
   docker stop $app-postgres-1
   ```

2. Move the current data aside and create an empty data directory. The old copy stays on the same filesystem, so
   check with `df -h /srv/brawltome/postgres` that it has room for the restored copy too:

   ```sh
   mv /srv/brawltome/postgres/pgdata /srv/brawltome/postgres/pgdata-before-restore
   install -d -o 70 -g 70 -m 0700 /srv/brawltome/postgres/pgdata
   ```

3. Restore with the image PostgreSQL runs. For a moment in time, set the time in UTC as below. For the latest state,
   leave out `--type`, `--target` and `--target-action`:

   ```sh
   docker run --rm --user 70:70 --tmpfs /tmp \
     -e PGDATA=/var/lib/postgresql/data/pgdata \
     -v /srv/brawltome/postgres:/var/lib/postgresql/data \
     -v /var/lib/brawltome-secrets/pgbackrest-restore-test.conf:/etc/pgbackrest/conf.d/repo-secrets.conf:ro \
     "$(docker inspect -f '{{.Image}}' $app-postgres-1)" \
     pgbackrest --stanza=brawltome --type=time '--target=2026-12-20 12:00:00+00' --target-action=promote restore
   ```

4. Start PostgreSQL. It replays WAL from R2 up to the target and then accepts writes. Wait for
   `database system is ready to accept connections`:

   ```sh
   docker start $app-postgres-1
   docker logs -f $app-postgres-1
   ```

5. Check the data, then start the services again:

   ```sh
   docker start $writers
   ```

6. Take a full backup, because the restored database writes its WAL on a new timeline:

   ```sh
   systemctl start brawltome-pgbackrest-backup.service
   ```

7. Delete `/srv/brawltome/postgres/pgdata-before-restore` once you no longer need it.

## Set up pgBackRest the first time

Do steps 1 to 3 before merging the pull request that adds pgBackRest. From that commit on, the postgres service mounts
`pgbackrest-repo.conf`, and a recreated postgres container does not start without it.

1. In Cloudflare, create the R2 bucket `brawltome-pgbackrest` and two R2 API tokens for that bucket only. Give one
   **Object Read & Write** and the other **Object Read only**. Limit both to the server's IP address, like the token
   for the game art bucket.
2. On your Mac, put a new passphrase on the clipboard without showing it, and paste it into a new 1Password item
   **BrawlTome pgBackRest**:

   ```sh
   openssl rand -base64 48 | tr -d '\n' | pbcopy
   ```

3. On the server, write both secret files with an editor, so the values stay out of the shell history:

   ```sh
   nano /var/lib/brawltome-secrets/pgbackrest-repo.conf
   nano /var/lib/brawltome-secrets/pgbackrest-restore-test.conf
   chown 70:70 /var/lib/brawltome-secrets/pgbackrest-*.conf
   chmod 0400 /var/lib/brawltome-secrets/pgbackrest-*.conf
   ```

   Each file holds its own key pair and the same passphrase:

   ```ini
   [global]
   repo1-s3-key=<access key ID>
   repo1-s3-key-secret=<secret access key>
   repo1-cipher-pass=<passphrase>
   ```

4. Do the maintenance restart below.

## Restart PostgreSQL on the new image

A deploy never recreates PostgreSQL, so the pgBackRest image and its settings start only with this restart. It also
moves PostgreSQL from 16.8 to 16.16. Requests fail while PostgreSQL restarts, and the worker retries its work
afterwards. The bloat cleanup in #366 can share this window.

1. Once the pull request is merged and deployed, the checkout holds the new `Dockerfile`. Keep the running image so
   you can go back:

   ```sh
   docker tag "$(docker inspect -f '{{.Image}}' $app-postgres-1)" $app-postgres:previous
   ```

2. Build the new image. Compose reads the environment Dokploy wrote to `.env`, and `BRAWLTOME_IMAGE_TAG` can be any
   commit because no other service is touched:

   ```sh
   export BRAWLTOME_IMAGE_TAG=<merged commit>
   docker compose -p $app -f compose.yml --env-file .env build postgres
   ```

3. Write the dirty buffers out first, so the shutdown is short, then recreate PostgreSQL alone:

   ```sh
   docker exec $app-postgres-1 psql -U brawltome_owner -d brawltome -c CHECKPOINT
   docker compose -p $app -f compose.yml --env-file .env up -d --no-deps --force-recreate --wait postgres
   ```

4. Create the stanza right away. Until it exists, every `archive_command` fails and WAL waits in `pg_wal`:

   ```sh
   docker exec $app-postgres-1 pgbackrest --stanza=brawltome stanza-create
   docker exec $app-postgres-1 pgbackrest --stanza=brawltome check
   ```

5. Install the timers and take the first full backup:

   ```sh
   backups/install-pgbackrest.sh
   systemctl start brawltome-pgbackrest-backup.service
   systemctl start brawltome-pgbackrest-monitor.service
   cat /srv/brawltome-observability/backup-integrity/brawltome-pgbackrest.prom
   ```

6. Run the restore test once and check that `brawltome_postgres_restore_test_ok` is 1:

   ```sh
   systemctl start brawltome-pgbackrest-restore-test.service
   cat /srv/brawltome-observability/backup-integrity/brawltome-restore-test.prom
   ```

7. Reindex the indexes PostgreSQL 16.16 asks for (see the next section):

   ```sh
   docker exec -i $app-postgres-1 psql -U brawltome_owner -d brawltome <<'SQL'
   SELECT format('REINDEX INDEX CONCURRENTLY %s', i.indexrelid::regclass)
   FROM pg_index i
   JOIN pg_class c ON c.oid = i.indexrelid
   JOIN pg_am am ON am.oid = c.relam
   WHERE am.amname = 'btree'
     AND EXISTS (
       SELECT 1 FROM pg_attribute a
       WHERE a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey) AND a.atttypid = 'bpchar'::regtype
     )
   \gexec
   SQL
   ```

8. Deploy the observability stack (`bun run infra:observability:deploy`), so the new alerts go live. Do this only
   after steps 5 and 6. Before then, PostgresWalArchiveFailing and PostgresRestoreTestFailed page because their
   metrics are missing.

If PostgreSQL does not become healthy in step 3, go back to the old image:

```sh
docker tag $app-postgres:previous $app-postgres:latest
docker compose -p $app -f compose.yml --env-file .env up -d --no-deps --force-recreate --wait postgres
```

The old image has no `archive_command`, so it runs as before. Going back from 16.16 to 16.8 is safe: minor versions
of PostgreSQL 16 share the data format.

### What PostgreSQL 16.9 to 16.16 asks for

The release notes of 16.9 to 16.16 list these steps after updating. Checked against the migrations on 2026-12-20:

- 16.16: B-tree indexes on `char(n)` columns can hold wrong deduplicated entries and need a `REINDEX`. The legacy
  import tables have `char(64)` checksum columns, so step 7 reindexes every B-tree index on a `char` column.
- 16.16 (GIN, GiST `gist_trgm_ops`, TOAST indexes after `REINDEX CONCURRENTLY`), 16.15 (`btree_gist`, `ltree`,
  `pgcrypto`, logical decoding plugins), 16.10 and 16.9 (BRIN indexes, self-referencing foreign keys on partitioned
  tables): none of these exist in BrawlTome, so nothing to do.

The base image also moves from Alpine 3.21 to 3.25. The database uses the libc collation `en_US.utf8`, and musl
compares strings byte by byte in every version, so existing indexes keep their order.

## Switch off the old backups

Do this once the first full backup and a restore test have passed.

1. In Dokploy, turn off the scheduled PostgreSQL backups of the compose.
2. Stop the old verifier: `systemctl disable --now brawltome-backup-integrity.timer`.
3. In Cloudflare, revoke the R2 key Dokploy used for its backups. Dokploy passed it to rclone on the command line, so
   treat it as leaked.
4. Delete the old dumps under `compose-program-virtual-microchip-uqxbrw_postgres/` in the old backup bucket, or add a
   lifecycle rule that expires them.
5. Remove PostgresBackupIntegrityFailed and the verifier in `infra/app/backups/` in a follow-up pull request.

## Try a change locally

`bash infra/app/tests/pgbackrest-end-to-end.sh` builds the postgres image, runs it from `infra/app/compose.yml` against
a local S3 server on an internal Docker network, takes a backup and runs the monitor and the restore test. It needs
Docker and takes a few minutes. CI does not run it.
