import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { PNG } from 'pngjs';

const hexColor = /^#[\da-f]{6}$/i;

export function readProjectBranding(projectDir) {
  const root = realpathSync(projectDir);
  const configFile = join(root, 'engine.project.json');
  const branding = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')).branding : undefined;
  if (branding === undefined) return undefined;
  const { directory, icon, androidBackground = '#ffffff' } = branding ?? {};
  if (typeof directory !== 'string' || !directory.split('/').every(part => /^[\w-]+$/.test(part))) {
    throw new Error('branding.directory must be a project-relative folder');
  }
  if (typeof icon !== 'string' || !/^[\w-]+\.png$/i.test(icon)) {
    throw new Error('branding.icon must be a PNG filename in branding.directory');
  }
  if (typeof androidBackground !== 'string' || !hexColor.test(androidBackground)) throw new Error('branding.androidBackground must be a six-digit hex color');
  const source = join(root, directory, icon);
  for (let path = source; path !== root; path = dirname(path)) {
    if (lstatSync(path).isSymbolicLink()) throw new Error('Branding paths cannot contain symlinks');
  }
  const bytes = readFileSync(source);
  const image = PNG.sync.read(bytes);
  if (image.width !== image.height || image.width < 256 || image.width > 2048) {
    throw new Error('branding.icon must be a square PNG between 256 and 2048 pixels');
  }
  return { source, bytes, image, androidBackground };
}

export function brandingWebPath(branding, publicDir) {
  const path = relative(realpathSync(publicDir), branding.source);
  if (path.startsWith('..'+sep) || path === '..' || isAbsolute(path)) {
    throw new Error('branding.directory must be inside the web public directory');
  }
  return path.split(sep).join('/');
}

export function gameBrandingPlugin() {
  let branding, href;
  return {
    name: 'infinite-game-branding',
    configResolved(config) {
      branding = readProjectBranding(config.root);
      if (!branding) return;
      if (!config.publicDir) throw new Error('Game branding requires a Vite public directory');
      href = config.base + brandingWebPath(branding, config.publicDir);
    },
    transformIndexHtml(html) {
      if (!branding) return;
      return {
        html: html.replaceAll('%GAME_BRAND_ICON%', href),
        tags: [{ tag: 'link', attrs: { rel: 'icon', type: 'image/png', href }, injectTo: 'head' }]
      };
    }
  };
}

function scaledIcon(source, size) {
  const image = new PNG({width:size, height:size});
  const ratio = source.width / size;
  const samples = Math.max(1, Math.ceil(ratio));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const channels = [0, 0, 0];
      let alpha = 0;
      for (let sy = 0; sy < samples; sy++) {
        const row = Math.floor((y + (sy + 0.5) / samples) * ratio);
        for (let sx = 0; sx < samples; sx++) {
          const column = Math.floor((x + (sx + 0.5) / samples) * ratio);
          const start = (row * source.width + column) * 4;
          const opacity = source.data[start + 3];
          alpha += opacity;
          for (let c = 0; c < 3; c++) channels[c] += source.data[start + c] * opacity;
        }
      }
      const start = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) image.data[start + c] = alpha ? Math.round(channels[c] / alpha) : 0;
      image.data[start + 3] = Math.round(alpha / (samples * samples));
    }
  }
  return image;
}

function windowsIcon(image) {
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const frames = sizes.map((size, index) => {
    const frame = PNG.sync.write(scaledIcon(image, size));
    const entry = 6 + index * 16;
    header[entry] = header[entry + 1] = size % 256;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(frame.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += frame.length;
    return frame;
  });
  return Buffer.concat([header, ...frames]);
}

function macIcon(image) {
  const frames = [[128,'ic07'], [256,'ic08'], [512,'ic09'], [1024,'ic10']].map(([size, kind]) => {
    const frame = PNG.sync.write(scaledIcon(image, size));
    const header = Buffer.alloc(8);
    header.write(kind);
    header.writeUInt32BE(header.length + frame.length, 4);
    return Buffer.concat([header, frame]);
  });
  const header = Buffer.alloc(8);
  header.write('icns');
  header.writeUInt32BE(header.length + frames.reduce((size, frame) => size + frame.length, 0), 4);
  return Buffer.concat([header, ...frames]);
}

export async function writeElectronBranding(branding, payload, platform = process.platform) {
  const folder = 'infinite-games/branding';
  await mkdir(join(payload, folder), {recursive:true});
  const window = folder+'/icon.png';
  await writeFile(join(payload, window), branding.bytes);
  let desktop = window;
  if (platform === 'win32' || platform === 'darwin') {
    desktop = folder + (platform === 'win32' ? '/icon.ico' : '/icon.icns');
    const image = platform === 'win32' ? windowsIcon(branding.image) : macIcon(branding.image);
    await writeFile(join(payload, desktop), image);
  }
  return {window, desktop};
}

export async function writeAndroidBranding(branding, resourceDir) {
  const tasks = [];
  async function put(path, data) {
    const file = join(resourceDir, path);
    await mkdir(dirname(file), {recursive:true});
    await writeFile(file, data);
  }
  for (const [density, size] of [['mdpi',48], ['hdpi',72], ['xhdpi',96], ['xxhdpi',144], ['xxxhdpi',192]]) {
    const directory = 'mipmap-'+density;
    const legacy = scaledIcon(branding.image, size);
    const png = PNG.sync.write(legacy);
    tasks.push(put(directory+'/ic_launcher.png', png), put(directory+'/ic_launcher_round.png', png));
    const canvasSize = size * 9 / 4;
    const foregroundSize = size * 3 / 2;
    const inset = Math.floor((canvasSize - foregroundSize) / 2);
    const mark = scaledIcon(branding.image, foregroundSize);
    const foreground = new PNG({width:canvasSize, height:canvasSize});
    PNG.bitblt(mark, foreground, 0, 0, foregroundSize, foregroundSize, inset, inset);
    tasks.push(put(directory+'/ic_launcher_foreground.png', PNG.sync.write(foreground)));
  }
  for (const name of ['ic_launcher', 'ic_launcher_round']) {
    tasks.push(put('mipmap-anydpi-v26/'+name+'.xml', '<?xml version="1.0" encoding="utf-8"?>\n'
      +'<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
      +'    <background android:drawable="@color/ic_launcher_background"/>\n'
      +'    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
      +'</adaptive-icon>\n'));
  }
  tasks.push(put('values/ic_launcher_background.xml', '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    +'    <color name="ic_launcher_background">'+branding.androidBackground+'</color>\n</resources>\n'));
  await Promise.all(tasks);
}
