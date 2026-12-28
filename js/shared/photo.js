// Reads the text in a photo, on the phone itself: the photo is never sent anywhere. The reader is Tesseract, in
// vendor/tesseract. It's about 5 MB to
// fetch, so it's left until it's first needed, and sw.js keeps it after that.

import { boxes, cardRows, joinRows, rowLines } from './card-lines.js';

const READER = new URL('../../vendor/tesseract/', import.meta.url).href;
const LARGEST = 4096; // the longest side of a photo that's kept, in pixels: phones limit how big a canvas can be
const MOST = 2200; // and of the part that's read: more is slower and reads no better

/** A photo from a file input, as a canvas, the right way up. */
export async function openPhoto(file) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    const scale = Math.min(LARGEST / Math.max(image.naturalWidth, image.naturalHeight), 1);
    return draw(image, image.naturalWidth * scale, image.naturalHeight * scale, scale);
  } finally { URL.revokeObjectURL(image.src); }
}

function draw(source, width, height, scale, x = 0, y = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  context.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
  context.drawImage(source, 0, 0);
  return canvas;
}

/** A photo turned a quarter to the right. */
export function turned(photo) {
  const canvas = document.createElement('canvas');
  canvas.width = photo.height;
  canvas.height = photo.width;
  const context = canvas.getContext('2d');
  context.setTransform(0, 1, -1, 0, photo.height, 0);
  context.drawImage(photo, 0, 0);
  return canvas;
}

/** Part of a photo, { x, y, width, height } from 0 to 1, at a good size to read. */
export function cutOut(photo, area) {
  const width = photo.width * area.width;
  const height = photo.height * area.height;
  const scale = Math.min(MOST / Math.max(width, height), 2);
  return draw(photo, width * scale, height * scale, scale, photo.width * area.x, photo.height * area.y);
}

/** Makes the paper white and the print dark, whatever the light or the colour behind it. */
export function clean(canvas) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const { width, height } = canvas;
  const picture = context.getImageData(0, 0, width, height);
  const { data } = picture;
  // How bright the paper is around each place: the brighter pixels of each square, smoothed with its neighbours
  const size = Math.max(12, Math.round(Math.max(width, height) / 60));
  const across = Math.ceil(width / size);
  const down = Math.ceil(height / size);
  const counts = new Uint32Array(across * down * 32);
  const grey = new Uint8Array(width * height);
  for (let y = 0, i = 0; y < height; y++) {
    const row = Math.floor(y / size) * across;
    for (let x = 0; x < width; x++, i++) {
      grey[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
      counts[(row + Math.floor(x / size)) * 32 + (grey[i] >> 3)]++;
    }
  }
  const paper = new Float32Array(across * down);
  for (let square = 0; square < paper.length; square++) {
    let total = 0;
    for (let level = 0; level < 32; level++) total += counts[square * 32 + level];
    let level = 31;
    for (let seen = 0; level > 0; level--) if ((seen += counts[square * 32 + level]) > total * 0.3) break;
    paper[square] = level * 8 + 4;
  }
  const smooth = paper.map((_, square) => {
    const x = square % across;
    const y = Math.floor(square / across);
    let sum = 0;
    let n = 0;
    for (let v = Math.max(0, y - 1); v <= Math.min(down - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(across - 1, x + 1); u++) { sum += paper[v * across + u]; n++; }
    return sum / n;
  });
  for (let y = 0, i = 0; y < height; y++) {
    const v = Math.min(Math.max(y / size - 0.5, 0), down - 1);
    const v0 = Math.floor(v);
    const v1 = Math.min(v0 + 1, down - 1);
    for (let x = 0; x < width; x++, i++) {
      const u = Math.min(Math.max(x / size - 0.5, 0), across - 1);
      const u0 = Math.floor(u);
      const u1 = Math.min(u0 + 1, across - 1);
      const above = smooth[v0 * across + u0] * (1 - u + u0) + smooth[v0 * across + u1] * (u - u0);
      const below = smooth[v1 * across + u0] * (1 - u + u0) + smooth[v1 * across + u1] * (u - u0);
      const level = grey[i] / Math.max(above * (1 - v + v0) + below * (v - v0), 24);
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.min(Math.max((level - 0.35) / 0.6, 0), 1) * 255;
    }
  }
  context.putImageData(picture, 0, 0);
  return canvas;
}

/** One name or amount from a table, straightened, on white, at the size that's read best. */
function cell(canvas, { x0, y0, x1, y1, slope, lines }) {
  const tall = 80 * lines;
  const scale = tall / (y1 - y0);
  const out = document.createElement('canvas');
  out.width = Math.round((x1 - x0) * scale) + 40;
  out.height = tall + 40;
  const context = out.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, out.width, out.height);
  context.beginPath();
  context.rect(20, 20, out.width - 40, tall);
  context.clip();
  context.setTransform(scale, -slope * scale, 0, scale, 20 - x0 * scale, 20 - y0 * scale + slope * scale * (x0 + x1) / 2);
  context.drawImage(canvas, 0, 0);
  return out;
}

const ANYWHERE = '11'; // ways to read: scattered text, one block, one line
const BLOCK = '6';
const LINE = '7';

let reader = null;
let report = () => {};

async function start() {
  const { default: Tesseract } = await import(`${READER}tesseract.esm.min.js`);
  const worker = await Tesseract.createWorker('eng', 1, {
    workerPath: `${READER}worker.min.js`,
    corePath: `${READER}tesseract-core-simd-lstm.wasm.js`,
    langPath: READER.replace(/\/$/, ''),
    workerBlobURL: false, // so that sw.js can keep its files
    cacheMethod: 'none',
    logger: ({ status, progress }) => { if (status === 'recognizing text') report(progress); },
  });
  await worker.setParameters({ user_defined_dpi: '300' });
  return worker;
}

/** The lines of text in a canvas. `progress` is called with 0 to 1 once the reader is ready. */
export async function readPhoto(canvas, progress) {
  reader ??= start();
  let worker;
  try { worker = await reader; } catch (error) { reader = null; throw error; } // so that another go fetches it again
  const read = async (image, mode, output = { text: true }) => {
    await worker.setParameters({ tessedit_pageseg_mode: mode });
    return (await worker.recognize(image, {}, output)).data;
  };

  clean(canvas);
  report = done => progress(done * 0.4);
  const { blocks } = await read(canvas, ANYWHERE, { blocks: true, text: false });
  report = () => {};
  const words = (blocks ?? []).flatMap(block => block.paragraphs).flatMap(part => part.lines).flatMap(line => line.words);
  let rows = cardRows(words.map(({ text, confidence, bbox }) => ({ text, conf: confidence, ...bbox })));

  if (rows[0]?.table) {
    for (const [i, row] of rows.entries()) {
      const box = boxes(row).name;
      const { text, confidence } = await read(cell(canvas, box), box.lines > 1 ? BLOCK : LINE);
      if (confidence > (row.name ? 25 : 50) && /\p{L}{3}/u.test(text)) row.name = text.replace(/\s+/g, ' ').trim();
      progress(0.4 + 0.3 * (i + 1) / rows.length);
    }
    rows = joinRows(rows);
    for (const [i, row] of rows.entries()) {
      const box = boxes(row).amount;
      const { text, confidence } = await read(cell(canvas, box), box.lines > 1 ? BLOCK : LINE);
      if (confidence > 20) row.again = text.trim();
      progress(0.7 + 0.3 * (i + 1) / rows.length);
    }
    return ['Ingredients', ...rowLines(rows)];
  }
  return rowLines(rows);
}
