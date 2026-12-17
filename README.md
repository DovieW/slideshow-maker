# slideshow-maker

Converts videos in `in/` to slideshow versions in `out/` using `bin/slideshow.sh`.

## Browser usage

Download an HTML file from [GitHub Releases](https://github.com/DovieW/slideshow-maker/releases)
and open it in a current Chrome or Firefox browser. Choose or drop a video, set
the slide interval (the default is three seconds), then create and download the MP4.
The video is processed locally in either version.

- `slideshow-online.html` is small and downloads FFmpeg when you start a conversion.
- `slideshow-offline.html` embeds FFmpeg and works without a connection.

The browser reads the selected file from disk as needed, with no fixed input
size limit in the app. The output MP4 must fit in browser memory. If memory
runs low, use the command below with your local input and output paths.

Build both files into `dist/` with `node web/build.mjs` (requires Node.js, npm,
and tar). Releases include the [engine source and license notices](web/ENGINE.md).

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
