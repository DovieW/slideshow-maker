# slideshow-maker

Converts videos in `in/` to slideshow versions in `out/` using `bin/slideshow.sh`.

## Browser usage

Download an HTML file from [GitHub Releases](https://github.com/DovieW/slideshow-maker/releases)
and open it in a current Chrome or Firefox browser. Choose a video, set the
milliseconds per slide (the default is 3000), then create and download the MP4.
The video is processed locally in either version.

- `slideshow-online.html` is small and downloads FFmpeg when you start a conversion.
- `slideshow-offline.html` embeds FFmpeg and works without a connection.

Build both files into `dist/` with `node web/build.mjs` (requires Node.js, npm,
and tar). The browser version has a 2 GiB input ceiling and can run out of
memory earlier. Use the command-line version for larger videos. Releases
include the [engine source and license notices](web/ENGINE.md).

## Local usage
```bash
bin/slideshow.sh --ms 3000 --file in/input.mp4 --out out/input.mp4
```

## GitHub Actions
On push to `master`, the workflow converts every file in `in/` into `out/` (same filename).

Set the milliseconds value as a **repository variable**:
- Settings → Secrets and variables → Actions → **Variables** → New repository variable
- Name: `SLIDESHOW_MS`
- Value: e.g. `3000`
