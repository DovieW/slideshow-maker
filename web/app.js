const form = document.querySelector('#converter');
const video = document.querySelector('#video');
const interval = document.querySelector('#interval');
const create = document.querySelector('#create');
const cancel = document.querySelector('#cancel');
const status = document.querySelector('#status');
const download = document.querySelector('#download');
const embeddedEngine = document.querySelector('#engine-js');
const embeddedWasm = document.querySelector('#engine-wasm');
let activeJob;
let downloadURL;

function clearDownload() {
  if (downloadURL) URL.revokeObjectURL(downloadURL);
  downloadURL = undefined;
  download.removeAttribute('href');
  download.hidden = true;
}

function finish(job, message) {
  if (activeJob !== job) return;
  job.abort.abort();
  job.worker?.terminate();
  if (job.workerURL) URL.revokeObjectURL(job.workerURL);
  activeJob = undefined;
  video.disabled = interval.disabled = create.disabled = false;
  cancel.hidden = true;
  status.textContent = message;
}

async function fetchEngineAsset(asset, signal) {
  const response = await fetch(asset.url, {
    credentials: 'omit',
    integrity: asset.integrity,
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (!response.ok) throw new Error(`Engine download failed (HTTP ${response.status}).`);
  return response.arrayBuffer();
}

async function start(event) {
  event.preventDefault();
  if (activeJob || !form.reportValidity()) return;
  clearDownload();

  const file = video.files[0];
  const milliseconds = interval.valueAsNumber;
  if (!file || file.size === 0) {
    status.textContent = 'Choose a non-empty video file.';
    return;
  }
  if (file.size >= 2 ** 31) {
    status.textContent = 'This video exceeds the browser converter’s size limit. Use the command-line converter.';
    return;
  }

  const job = { abort: new AbortController() };
  activeJob = job;
  video.disabled = interval.disabled = create.disabled = true;
  cancel.hidden = false;
  cancel.focus();

  try {
    if (!globalThis.Worker || !globalThis.WebAssembly || !Uint8Array.fromBase64) {
      throw new Error('This browser is missing features required by the converter. Try a current Chrome or Firefox.');
    }
    status.textContent = ENGINE_ASSETS ? 'Downloading FFmpeg…' : 'Loading FFmpeg…';
    const [engine, wasm] = ENGINE_ASSETS
      ? await Promise.all(ENGINE_ASSETS.map(asset => fetchEngineAsset(asset, job.abort.signal)))
      : [embeddedEngine.textContent, embeddedWasm.textContent];
    if (activeJob !== job) return;

    status.textContent = 'Loading FFmpeg…';
    job.workerURL = URL.createObjectURL(new Blob([
      `(${slideshowWorker.toString()})();`,
    ], { type: 'text/javascript' }));
    job.worker = new Worker(job.workerURL);
    job.worker.onerror = () => finish(job, 'The conversion worker stopped. Try again or use the command-line converter.');
    job.worker.onmessage = ({ data }) => {
      if (activeJob !== job) return;
      if (data.error) {
        finish(job, `Conversion failed. ${data.error}`);
        return;
      }
      if (data.status) {
        status.textContent = data.status;
        return;
      }

      try {
        downloadURL = URL.createObjectURL(new Blob([data.result], { type: 'video/mp4' }));
        const stem = file.name.replace(/(?<=.)\.[^.]+$/, '');
        download.href = downloadURL;
        download.download = `${stem}_slideshow_${milliseconds}ms.mp4`;
        download.hidden = false;
        finish(job, 'Your slideshow is ready.');
        download.focus();
      } catch (error) {
        clearDownload();
        finish(job, `Could not prepare the download. ${error.message}`);
      }
    };
    const transfer = ENGINE_ASSETS ? [engine, wasm] : [];
    job.worker.postMessage({ file, milliseconds, engine, wasm }, transfer);
  } catch (error) {
    finish(job, `Could not load FFmpeg. ${error.message}${ENGINE_ASSETS ? ' Check your connection or use the offline HTML.' : ''}`);
  }
}

form.addEventListener('submit', start);
form.addEventListener('change', () => {
  clearDownload();
  status.textContent = '';
});
cancel.addEventListener('click', () => {
  finish(activeJob, 'Conversion canceled.');
  create.focus();
});
window.addEventListener('pagehide', event => {
  if (activeJob) finish(activeJob, 'Conversion canceled.');
  if (!event.persisted) clearDownload();
});
