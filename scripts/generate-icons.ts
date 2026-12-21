import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
async function main() {
const opaqueSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0f766e"/><path d="M116 128h280M116 184h256M252 128c80 0 134 24 134 68 0 50-49 76-130 76h-76l176 152" fill="none" stroke="#fff" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const png = async (size: number) => sharp(Buffer.from(opaqueSvg)).resize(size, size).png().toBuffer();
const publicDir = path.join(root, 'public');
await fs.mkdir(publicDir, { recursive: true });
await fs.writeFile(path.join(root, 'src/app/apple-icon.png'), await png(180));
await fs.writeFile(path.join(publicDir, 'icon-192.png'), await png(192));
await fs.writeFile(path.join(publicDir, 'icon-512.png'), await png(512));
await fs.writeFile(path.join(publicDir, 'icon-maskable-512.png'), await png(512));

const images = await Promise.all([16, 32, 48].map(png));
const header = Buffer.alloc(6 + images.length * 16);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
let offset = header.length;
images.forEach((image, i) => {
  const entry = 6 + i * 16;
  header[entry] = [16, 32, 48][i]; header[entry + 1] = [16, 32, 48][i];
  header.writeUInt16LE(1, entry + 4); header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(image.length, entry + 8); header.writeUInt32LE(offset, entry + 12);
  offset += image.length;
});
await fs.writeFile(path.join(root, 'src/app/favicon.ico'), Buffer.concat([header, ...images]));
}
void main();
