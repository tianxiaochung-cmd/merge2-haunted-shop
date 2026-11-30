const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const THREE = require('../three.min.js');

const root = path.join(__dirname, '../assets');
const dataURL = (data, mime) => `data:${mime};base64,${data.toString('base64')}`;
const read = (file) => fs.readFileSync(path.join(root, file));
const convert = (file, args) => execFileSync('ffmpeg', [
  '-v', 'error', '-xerror', '-i', path.resolve(root, file), '-frames:v', '1', ...args, 'pipe:1',
], { maxBuffer: 32 * 1024 * 1024 });

function surface(name) {
  const base = `polyhaven/${name}/${name}`;
  const diffuse = dataURL(read(`${base}_diff_1k.jpg`), 'image/jpeg');
  const linearMap = (file) => dataURL(convert(file, [
    '-vf', 'scale=512:512:flags=area,format=rgb24', '-c:v', 'png', '-f', 'image2pipe',
  ]), 'image/png');
  // FFmpeg cannot decode these single-channel DWAA files directly.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shop-exr-'));
  try {
    const rough = path.join(tmp, 'rough.exr');
    execFileSync('exrmaketiled', ['-z', 'zip', path.join(root, `${base}_rough_1k.exr`), rough]);
    return { diffuse, normal: linearMap(`${base}_nor_gl_1k.exr`), roughness: linearMap(rough) };
  } finally {
    fs.rmSync(tmp, { recursive: true });
  }
}

const width = 512, height = 256, pixels = width * height;
const stride = width * 4, sourcePixels = pixels * 16;
const sky = convert('polyhaven/moonlit_golf/moonlit_golf_2k.hdr', [
  '-pix_fmt', 'gbrpf32le', '-f', 'rawvideo',
]);
if (sky.length !== sourcePixels * 12) throw new Error('Expected a 2048x1024 RGB HDRI');
const hdr = Buffer.alloc(pixels * 8);
for (let i = 0; i < pixels; i++) {
  const topLeft = Math.floor(i / width) * 4 * stride + (i % width) * 4;
  // Average in linear HDR; swscale clips values above 1 during resize.
  for (const [channel, plane] of [[0, 2], [1, 0], [2, 1]]) {
    let sum = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      sum += sky.readFloatLE((plane * sourcePixels + topLeft + y * stride + x) * 4);
    }
    hdr.writeUInt16LE(THREE.DataUtils.toHalfFloat(Math.max(0, Math.min(sum / 16, 65504))), (i * 4 + channel) * 2);
  }
  hdr.writeUInt16LE(0x3c00, (i * 4 + 3) * 2);
}

const data = {
  floor: surface('black_painted_planks'),
  wall: surface('broken_brick_wall'),
  sky: { width, height, rgba16le: hdr.toString('base64') },
  particles: Object.fromEntries(['spark_04', 'star_04', 'flare_01', 'light_01'].map(
    (name) => [name, dataURL(read(`kenney-particles/${name}.png`), 'image/png')],
  )),
};

const spooky = 'spooky-bits/Spooky-Bits-16x16/singles/1x';
const garebear = 'garebear/halloween-pack/sprites/1x';
const png = (file) => dataURL(read(`${file}.png`), 'image/png');
const pixels16 = (file) => {
  const rgba = convert(`${file}.png`, ['-pix_fmt', 'rgba', '-f', 'rawvideo']);
  if (rgba.length !== 16 * 16 * 4) throw new Error(`Expected a 16x16 sprite: ${file}`);
  return rgba;
};

// Compose only from supplied source pixels, with nearest-neighbor sampling and exact palette swaps.
function composite(...layers) {
  const rgba = Buffer.alloc(16 * 16 * 4);
  for (const [file, colors = {}, left = 0, top = 0, size = 16] of layers) {
    const source = pixels16(file);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = left + x, dy = top + y;
      if (dx < 0 || dx >= 16 || dy < 0 || dy >= 16) continue;
      const src = (Math.floor(y * 16 / size) * 16 + Math.floor(x * 16 / size)) * 4;
      if (!source[src + 3]) continue;
      const dst = (dy * 16 + dx) * 4;
      const replacement = colors[source.subarray(src, src + 3).toString('hex')];
      source.copy(rgba, dst, src, src + 4);
      if (replacement) rgba.writeUIntBE(Number.parseInt(replacement, 16), dst, 3);
    }
  }
  const file = execFileSync('ffmpeg', [
    '-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', '16x16', '-i', 'pipe:0',
    '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', 'pipe:1',
  ], { input: rgba });
  return dataURL(file, 'image/png');
}

data.sprites = {
  candle: png(`${spooky}/props/candle`),
  pumpkin: png(`${spooky}/pumpkins/pumpkin_grin`),
  'bat-candy': composite(
    [`${spooky}/creatures/bat`, { '1a1020': '38274d', '38304a': '715688' }, 0, -2],
    [`${spooky}/candy/candy_wrap`, {}, 4, 5, 8],
  ),
  'ghost-cookie': composite(
    [`${spooky}/ghosts/ghost_shy`, { '1a1020': '603728', c0c0d0: 'e7ad69', e85060: 'a75b41' }],
  ),
  'witch-potion': png(`${spooky}/props/spooky_potion`),
  'haunted-lantern': composite(
    [`${spooky}/props/cauldron`, { '38a048': '146b6d', '60d070': '8ff6c9' }, 2, 3, 12],
    [`${spooky}/props/candle`, { f0a040: '39cfac', fff080: 'a5ffdc' }, 4, 0, 8],
  ),
  'skull-cake': composite(
    [`${spooky}/candy/chocolate`, { '201828': 'a45267', '38304a': 'e893a7' }, 0, 4],
    [`${spooky}/creatures/skull`, {}, 2, -1, 12],
  ),
  'golden-pumpkin': composite(
    [`${spooky}/pumpkins/pumpkin_wink`, {
      e07020: 'edaf35', f0a040: 'ffdf75', e8c040: 'fff0a0', '38a048': 'af7a26', '60d070': 'edd16c',
    }],
  ),
};
data.actors = {
  customer: Array.from({ length: 4 }, (_, i) => png(`${garebear}/ghost_float_${i}`)),
  imp: Array.from({ length: 2 }, (_, i) => composite(
    [`${garebear}/bat_${i}`, { '6b3fa0': 'ca474d', '3f2615': '8b3147', c0392b: 'ffd078' }],
  )),
};

// A classic script works from file://, where fetch and WebGL image uploads cannot read sibling files.
fs.writeFileSync(path.join(root, 'webgl-data.js'),
  `// Generated by node vendor/tools/build-assets.cjs. Do not edit.\nwindow.SHOP_ASSETS = ${JSON.stringify(data, null, 2)};\n`);
