# FFmpeg.wasm engine source

The HTML variants use the unmodified single-thread UMD build of
[`@ffmpeg/core@0.12.10`](https://www.npmjs.com/package/@ffmpeg/core/v/0.12.10).
The engine is GPL-2.0-or-later and includes FFmpeg and third-party libraries.
Each source archive contains its upstream copyright and license notices.

The ffmpeg.wasm source archive contains the upstream Dockerfile, Makefile,
build scripts, and FFmpeg bindings. In that tree, `make prd` builds the
single-thread engine with Docker Buildx and Emscripten 3.1.40. The manifest
records the revisions for the upstream Dockerfile refs, resolving branch
refs as of the npm publication time. To use the bundled sources, extract
each archive separately and point the Dockerfile source stages to those
trees in place of the remote checkouts. Put the googletest tree under
`test/extra/googletest` in zimg if reproducing its recursive checkout.

`node web/build.mjs` checks the SHA-384 hashes of the upstream engine files
and packages the original bytes into the standalone offline HTML.
