// Serialized by the build and started as a classic Blob worker from the HTML page.
function slideshowWorker() {
  self.onmessage = async ({ data }) => {
    const { file, milliseconds, engine, wasm } = data;
    const input = '/input/video';
    const output = '/slideshow.mp4';
    const errors = [];

    try {
      const engineURL = URL.createObjectURL(new Blob([
        typeof engine === 'string' ? Uint8Array.fromBase64(engine) : engine,
      ], { type: 'text/javascript' }));
      try {
        importScripts(engineURL);
      } finally {
        URL.revokeObjectURL(engineURL);
      }

      const core = await createFFmpegCore({
        wasmBinary: typeof wasm === 'string' ? Uint8Array.fromBase64(wasm) : wasm,
      });
      core.setLogger(({ type, message }) => {
        if (type === 'stderr' && message !== 'Aborted()') {
          errors.push(message);
          if (errors.length > 4) errors.shift();
        }
      });

      core.FS.mkdir('/input');
      core.FS.mount(core.FS.filesystems.WORKERFS, {
        blobs: [{ name: 'video', data: file }],
      }, '/input');

      // Keep the sampling and encoding arguments in sync with bin/slideshow.sh.
      const fps = `1000/${milliseconds}`;
      self.postMessage({ status: 'Creating slideshow…' });
      const code = core.exec(
        '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file',
        '-i', input, '-map', '0:v:0', '-map', '0:a?',
        '-vf', `fps=${fps}`, '-vsync', 'cfr', '-r', fps,
        '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
        '-c:a', 'copy', '-shortest', '-movflags', '+faststart', output,
      );
      if (code !== 0) throw new Error(errors.join(' ') || `FFmpeg exited with code ${code}.`);

      // With a long interval, FFmpeg can exit successfully without writing a frame.
      let videoStream = false;
      core.reset();
      core.setLogger(({ type, message }) => {
        if (type === 'stdout' && message.trim() === 'video') videoStream = true;
      });
      // This core leaves its return-code slot unset on a successful probe.
      core.ffprobe(
        '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_type',
        '-of', 'csv=p=0', output,
      );
      if (!videoStream) {
        throw new Error('No video frames were written. Try a shorter slide interval.');
      }

      const result = core.FS.readFile(output);
      self.postMessage({ result }, [result.buffer]);
    } catch (error) {
      self.postMessage({ error: error.message || String(error) });
    }
  };
}
