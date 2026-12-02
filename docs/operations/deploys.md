# Deploys

How a release reaches production, how to check one, and which changes need extra care. The rules a migration or a pool
size has to follow are in [`CONTRIBUTING.md`](../../CONTRIBUTING.md) under "Rules that are easy to break".

## What a deploy does

1. A push to `master` starts CI. When every check is green the `deploy` job promotes the images to their `<sha>` tag
   and runs `infra/app/trigger-deploy.ts`, which asks Dokploy to deploy and waits for the result.
2. Dokploy checks out the head of `master` and runs `infra/app/deploy.sh`. Its header describes every step; in short:
   - it tags the images that are running as `:previous` and pulls the release images
   - it starts PostgreSQL only if it isn't running, and never recreates it
   - it runs the migrations while the old release still serves
   - it replaces `api`, `web` and `site` one at a time: the new container starts beside the old one, and the old one
     stops once the new one is healthy and Traefik routes to it
   - it recreates the other services (the operations worker is replaced, not overlapped)
   - it smoke-tests the new containers, and puts the `:previous` images back when a check fails

Deploy jobs wait for each other in one queue. A run whose commit is no longer the head of `master` skips its deploy
and logs "A newer commit is on the branch", because Dokploy would deploy the head and the head's images are not
promoted yet. So after merging several pull requests in a row, only the newest run deploys, and it ships all of them.

## Checking a deploy

The smoke checks ask the new containers directly, after the swap. They don't see a request that failed while the
containers were being swapped. To see those:

- Read Traefik's access log on the host (`/etc/dokploy/traefik/dynamic/access.log`) for the minutes of the deploy and
  look for entries of the BrawlTome hosts with a `DownstreamStatus` of 500 or more.
- Open pages that load data: a player page, a guild page, the leaderboard. `/` alone says little.
- The page view counter (`analytics_pageviews_total`) starts at 0 in a new api container and stays there until a
  visit is counted. Open a page in a normal browser to see it move: the site leaves automated browsers
  (`navigator.webdriver`) out.

Known gap: the site calls the api at `INTERNAL_API_URL` inside the Docker network, not through Traefik, so the drain
and the retry middleware don't cover those calls. While the api is swapped, a few player and guild page requests can
get an error page, at once or after the 10 s timeout in `apps/site/src/server/api.ts`. It passes within seconds.

## Changes that need care

- **Changing a router's labels.** During the swap the old and the new container both define the router, each with its
  own labels. Traefik logs "Router defined multiple times with different configurations" and drops that router until
  the old container is gone, so its paths answer 404 or fall through to another router for a moment. This only
  happens on the deploy that changes the labels. Ship such a change on its own and outside busy hours.
- **Adding a route to the site.** The paths the site answers are one Traefik rule on the `site` service in
  `infra/app/compose.yml`; everything else on `brawltome.app` goes to `web`. A new path goes into that rule, into the
  pinned copy in `infra/app/verify-rendered-topology.ts` and into `infra/app/tests/rendered-topology.test.ts`.
  `bun run infra:app:check` fails when they differ. This changes the router's labels, so the point above applies.
- **Turning on a Traefik health check.** Ship the endpoint one release before the label that points at it. A rollback
  starts the previous image with the new labels still known to Traefik; when that image doesn't answer the path, its
  container is marked down and the router answers 503 while `deploy.sh` reports a clean rollback.
- **Recreating a domain in Dokploy.** The `api` and `web` labels name the router and service Dokploy generated for
  each domain. A recreated domain gets new names, and the health check and retry labels then apply to nothing without
  any error. Update the names in `infra/app/compose.yml` in the same change.

## Rolling back by hand

`deploy.sh` rolls back on its own when the smoke checks fail. To go back to an older commit otherwise, revert on
`master` and let CI deploy it.

If that is not possible, use the `docker compose ... up -d --no-deps` command in the header of `infra/app/deploy.sh`.
It names only the app services and restarts them on the images of a commit CI already pushed. Never clear the Command
setting of the compose in Dokploy: without it Dokploy runs a plain `compose up --build`, which builds the postgres
image and can recreate the database container.
