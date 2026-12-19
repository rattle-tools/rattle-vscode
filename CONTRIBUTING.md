# Contributing

```sh
npm ci && npm run lint && npm test && npm run test:smoke
xvfb-run -a npm run test:integration     # needs a display on Linux
npm run package                           # builds the .vsix
```

Rules: never pass `--unproved` from the extension; keep parsing in `src/core` with tests against
real captured output; do not claim features that are not tested. Changes go through pull requests.

## Publishing to the Visual Studio Marketplace (manual, not done yet)
1. Create the publisher `rattle-tools` at https://marketplace.visualstudio.com/manage.
2. Create an Azure DevOps personal access token with Marketplace > Manage scope.
3. Store it as secret `VSCE_PAT` in a protected `marketplace` environment.
4. Run the `publish-marketplace` workflow manually for a released tag.
Add a 128x128 PNG icon (`"icon"` in package.json) first; the Marketplace page looks unfinished without one.
