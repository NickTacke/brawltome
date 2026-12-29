# Desktop releases

How a new version of the Windows app gets out. Nothing here needs a Windows PC: GitHub builds, signs, installs and
tests it (`.github/workflows/desktop-release.yml`).

## Releasing

1. Set the version and open a pull request with the three files it changes:

   ```bash
   bun apps/desktop/scripts/set-version.ts 0.2.0
   ```

2. Rehearse the branch, or `master` once it is merged. A rehearsal does everything a release does except publishing:

   ```bash
   gh workflow run desktop-release.yml --ref <branch>
   ```

   A ref whose version is already out is built as the next patch with `-rehearsal`, because installs only take a newer
   version. Look at the screenshots in the run's `acceptance-*` artifacts before going on. Don't hand out the
   installer of such a run: its version is ahead of the next release, so it would skip that one.
3. Tag the merged commit. The same build and checks run again, and only then is it published:

   ```bash
   git tag v0.2.0 && git push origin v0.2.0
   ```

4. Add the new version to the `acceptance` matrix in the workflow, so the next release is tested as an update from it.

If a run on a tag fails its checks, fix it, and release the next version. If it fails while publishing, run the same tag
again with `gh workflow run desktop-release.yml -f tag=v0.2.0`: a release that is already out stays as it is, and the
update feed gets its file.

## Who gets what

- A plain version (`v0.2.0`) becomes GitHub's latest release, where 0.1 and 0.2.0-beta.1 installs look for updates. It
  also goes into the `desktop-latest` release, which every later version reads.
- A version with a suffix (`v0.3.0-beta.1`) is a pre-release. No install updates to it: testers download it from its
  release page, and move on to the next plain version by themselves.

There is no way back for installs that took an update, as they only take newer versions. Fix a bad release with a new
one.

## What is checked

Each check runs on a clean Windows with the scripts in `apps/desktop/scripts/acceptance/`, in an account without
administrator rights:

- **installed-app**: first start, closing, a second start, starting with Windows, Task Manager, uninstalling and
  installing again.
- **update-from-…**: a released version gets the new one from its own feed, installs it by itself and comes back with
  its settings. A local server stands in for github.com, so the real feeds stay as they are.

Not checked, because a runner has no game: reading Brawlhalla, the overlay over it, and holding an update back while
it runs. The installer has no Windows code signature either, so a browser download may show a SmartScreen warning.
