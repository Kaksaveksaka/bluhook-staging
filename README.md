# Bluhook Staging Hub (`staging.thebluhook.com`)

Central GitHub Pages staging library for all Bluhook HTML games, deployed exclusively via GitHub Actions.

## 1. One-time Hub Setup

1. Create a new GitHub repo: **`Kaksaveksaka/bluhook-staging`**.
2. Push this folder to it:
   ```sh
   cd bluhook-staging
   git init -b main
   git add .
   git commit -m "chore: initialize staging hub"
   git remote add origin https://github.com/Kaksaveksaka/bluhook-staging.git
   git push -u origin main
   ```
3. In **`Kaksaveksaka/bluhook-staging` → Settings → Pages**:
   - **Source**: **GitHub Actions**
   - **Custom domain**: `staging.thebluhook.com` (enable **Enforce HTTPS** once DNS resolves)
4. In your DNS provider for `thebluhook.com`, add a `CNAME` record:
   - **Host / Name**: `staging`
   - **Target / Value**: `kaksaveksaka.github.io`
5. Create one **Fine-grained Personal Access Token** (`STAGING_TOKEN`) with:
   - Repository access: **`Kaksaveksaka/bluhook-staging`**
   - Permissions: **Contents: Read and write**
   - Add it as a repository secret named `STAGING_TOKEN` on each game repo (or once as an Organization secret if using a GitHub org).

## 2. Connect Any HTML Game Repo (Same Workflow Everywhere)

Drop `.github/workflows/stage.yml` into any game repo:

```yaml
name: Publish to Staging

on:
  push:
    branches: [main, develop, staging-wip]
  workflow_dispatch:

jobs:
  stage:
    uses: Kaksaveksaka/bluhook-staging/.github/workflows/publish-game.yml@main
    with:
      dist_dir: dist              # path to built HTML files (e.g. arrow-escape/dist)
      # build_cmd: npm ci && npm run build   # optional for Vite/Phaser/TS games
      # title: My Game                       # optional (defaults to repo name)
      # thumbnail: thumb.png                 # optional (auto-detects thumb/cover/favicon)
      is_wip: ${{ github.ref_name == 'staging-wip' }}
    secrets:
      STAGING_TOKEN: ${{ secrets.STAGING_TOKEN }}
```

## 3. Pushing WIP Builds from Terminal

In any game repo with `scripts/stage-wip.mjs`, run:
```sh
npm run stage:wip
```
This snapshots your current working tree (including uncommitted local edits) without modifying your branch or git index, force-pushes to `origin/staging-wip`, and publishes to:
`https://staging.thebluhook.com/<game-id>/wip/`
