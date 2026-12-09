# Contributing

(All the following commands are expected to be run from the repository root, unless stated
otherwise.)

## Install Development Dependencies

We assume you have [Node.js 20.x](https://nodejs.org/en/download/) installed.
The package manager `npm` is expected to be part of the Node.js, so you do not have to install it
separately.

To install the development dependencies of the project, call:
```
npm ci
```

## Compile

```
npm run compile
```

## Lint

To check formatting and lint the code:
```
npm run check
```

To automatically fix some of the issues:
```
npm run fix
```

## Try It Out

There are no automated tests. To try your changes, open the repository in VS Code and
press F5 (the "Run Extension" launch configuration). This opens a second VS Code window
with the extension loaded; its logs appear in that window's "CrossHair" output panel.

## Package

To build the `.vsix` file that is published:
```
npx @vscode/vsce package
```

## Release

1. Set `version` in `package.json` and write its notes under "Release Notes" in the README.
2. Publish a GitHub release whose tag is the version, e.g.
   `gh release create v0.4.0 --target main --title 0.4.0 --generate-notes`.

Publishing the release runs `.github/workflows/publish.yml`. It publishes to the
Visual Studio Marketplace through the publisher's Trusted Publishing policy (no
token needed), and to Open VSX when the `OVSX_PAT` secret is set. The Marketplace
rejects a version it already has, so re-run a failed job instead of making a new
release.

## Commit Messages

We follow 
[the guideline written by Chris Beam](https://chris.beams.io/posts/git-commit/):

1) Separate subject from body with a blank line
2) Limit the subject line to 50 characters
3) Capitalize the subject line
4) Do not end the subject line with a period
5) Use the imperative mood in the subject line
6) Wrap the body at 72 characters
7) Use the body to explain *what* and *why* vs. *how*