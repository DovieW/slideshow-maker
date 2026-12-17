const form = document.querySelector('#converter');
const video = document.querySelector('#video');
const dropZone = document.querySelector('#drop-zone');
const picker = document.querySelector('#picker');
const fileRow = document.querySelector('#file-row');
const changeFile = document.querySelector('#change-file');
const preview = document.querySelector('#preview');
const previewFallback = document.querySelector('#preview-fallback');
let previewURL;
const videoDetail = document.querySelector('#video-detail');
const interval = document.querySelector('#interval');
const create = document.querySelector('#create');
const cancel = document.querySelector('#cancel');
const feedback = document.querySelector('#feedback');
const status = document.querySelector('#status');
const progress = document.querySelector('#progress');
const resultSize = document.querySelector('#result-size');
const download = document.querySelector('#download');
const embeddedEngine = document.querySelector('#engine-js');
const embeddedWasm = document.querySelector('#engine-wasm');
let activeJob;
let downloadURL;

function formatSize(bytes) {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'];
  let unit = 0;
  while (bytes >= 1000 && unit < units.length - 1) {
    bytes /= 1000;
    unit++;
  }
  return new Intl.NumberFormat(undefined, {
    style: 'unit', unit: units[unit], maximumFractionDigits: 1,
  }).format(bytes);
}

function showStatus(message, state) {
  if (state) feedback.dataset.state = state;
  else delete feedback.dataset.state;
  status.textContent = message;
}

function clearDownload() {
  if (downloadURL) URL.revokeObjectURL(downloadURL);
  downloadURL = undefined;
  download.removeAttribute('href');
  download.hidden = true;
  create.hidden = false;
  resultSize.hidden = true;
}

function resetFeedback() {
  clearDownload();
  showStatus('');
}

function updateFile() {
  const file = video.files[0];
  preview.pause();
  preview.removeAttribute('src');
  preview.load();
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = undefined;
  picker.hidden = Boolean(file);
  fileRow.hidden = !file;
  preview.hidden = !file;
  previewFallback.hidden = true;
  (file ? changeFile : picker).append(video);
  video.setAttribute('aria-label', file ? 'Change file' : 'Choose video file');
  videoDetail.textContent = file ? `${file.name} · ${formatSize(file.size)}` : '';
  if (file) {
    previewURL = URL.createObjectURL(file);
    preview.src = previewURL;
  }
  create.disabled = !file;
  resetFeedback();
}

preview.addEventListener('error', () => {
  if (!preview.error || !previewURL) return;
  preview.hidden = true;
  previewFallback.hidden = false;
});

function setBusy(busy) {
  video.disabled = interval.disabled = busy;
  create.disabled = busy || !video.files.length;
  cancel.hidden = progress.hidden = !busy;
}

function finish(job, message, state) {
  if (!job || activeJob !== job) return;
  const hadFocus = document.activeElement === cancel;
  job.abort.abort();
  job.worker?.terminate();
  if (job.workerURL) URL.revokeObjectURL(job.workerURL);
  activeJob = undefined;
  setBusy(false);
  showStatus(message, state);
  if (hadFocus) (download.hidden ? create : download).focus();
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
  const milliseconds = Math.round(interval.valueAsNumber * 1000);
  if (!file || file.size === 0) {
    showStatus('Choose a non-empty video file.', 'error');
    video.focus();
    return;
  }

  const job = { abort: new AbortController() };
  activeJob = job;
  preview.pause();
  setBusy(true);
  cancel.focus();

  try {
    if (!globalThis.Worker || !globalThis.WebAssembly || !Uint8Array.fromBase64) {
      throw new Error('This browser is missing features required by the converter. Try a current Chrome or Firefox.');
    }
    showStatus(ENGINE_ASSETS ? 'Downloading FFmpeg…' : 'Loading FFmpeg…', 'working');
    const [engine, wasm] = ENGINE_ASSETS
      ? await Promise.all(ENGINE_ASSETS.map(asset => fetchEngineAsset(asset, job.abort.signal)))
      : [embeddedEngine.textContent, embeddedWasm.textContent];
    if (activeJob !== job) return;

    showStatus('Loading FFmpeg…', 'working');
    job.workerURL = URL.createObjectURL(new Blob([
      `(${slideshowWorker.toString()})();`,
    ], { type: 'text/javascript' }));
    job.worker = new Worker(job.workerURL);
    job.worker.onerror = () => finish(job, 'The conversion worker stopped. Try again or use the command-line converter.', 'error');
    job.worker.onmessage = ({ data }) => {
      if (activeJob !== job) return;
      if (data.error) {
        finish(job, `Conversion failed. ${data.error}`, 'error');
        return;
      }
      if (data.status) {
        showStatus(data.status, 'working');
        return;
      }

      try {
        downloadURL = URL.createObjectURL(new Blob([data.result], { type: 'video/mp4' }));
        const stem = file.name.replace(/(?<=.)\.[^.]+$/, '');
        download.href = downloadURL;
        download.download = `${stem}_slideshow_${milliseconds}ms.mp4`;
        download.hidden = false;
        create.hidden = true;
        resultSize.textContent = formatSize(data.result.byteLength);
        resultSize.hidden = false;
        finish(job, 'Slideshow ready', 'ready');
      } catch (error) {
        clearDownload();
        finish(job, `Could not prepare the download. ${error.message}`, 'error');
      }
    };
    const transfer = ENGINE_ASSETS ? [engine, wasm] : [];
    job.worker.postMessage({ file, milliseconds, engine, wasm }, transfer);
  } catch (error) {
    finish(job, `Could not load FFmpeg. ${error.message}${ENGINE_ASSETS ? ' Check your connection or use the offline HTML.' : ''}`, 'error');
  }
}

form.addEventListener('submit', start);
video.addEventListener('change', updateFile);
interval.addEventListener('input', resetFeedback);

dropZone.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = activeJob ? 'none' : 'copy';
  if (!activeJob) dropZone.dataset.dragging = '';
});
dropZone.addEventListener('dragleave', event => {
  if (!dropZone.contains(event.relatedTarget)) delete dropZone.dataset.dragging;
});
dropZone.addEventListener('drop', event => {
  delete dropZone.dataset.dragging;
  const { files } = event.dataTransfer;
  if (!files.length) return;
  event.preventDefault();
  if (activeJob) return;
  if (files.length !== 1) {
    resetFeedback();
    showStatus('Drop one video at a time.', 'error');
    return;
  }
  video.files = files;
  updateFile();
});
window.addEventListener('drop', event => {
  if (event.dataTransfer.files.length) event.preventDefault();
});
cancel.addEventListener('click', () => {
  finish(activeJob, 'Conversion canceled.', 'idle');
});
window.addEventListener('pagehide', event => {
  if (activeJob) finish(activeJob, 'Conversion canceled.', 'idle');
  if (!event.persisted) resetFeedback();
});
