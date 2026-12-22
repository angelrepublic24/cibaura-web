// Build the browser and Home Screen sizes from the same artwork used by the site.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const file = (name) => fileURLToPath(new URL("../" + name, import.meta.url));
const mark = await readFile(file("public/brand/isotype.png"));
const check = process.argv.includes("--check");

function png(size, inset = 0) {
  const width = size - 2 * inset;
  const background = { r: 255, g: 255, b: 255, alpha: inset ? 1 : 0 };
  let image = sharp(mark).resize(width, width, { fit: "contain", background });
  if (inset) {
    // Apple touch icons use an opaque tile with room for rounded corners.
    image = image.flatten({ background }).extend({
      top: inset, bottom: inset, left: inset, right: inset, background,
    });
  }
  return image.png({ compressionLevel: 9 }).toBuffer();
}

// A multi-size ICO keeps browsers from downsampling a single small bitmap.
async function ico(sizes) {
  const images = await Promise.all(sizes.map((size) => png(size)));
  const dir = Buffer.alloc(6 + images.length * 16);
  dir.writeUInt16LE(1, 2);
  dir.writeUInt16LE(images.length, 4);
  let offset = dir.length;
  images.forEach((image, i) => {
    const pos = 6 + i * 16;
    dir[pos] = dir[pos + 1] = sizes[i] === 256 ? 0 : sizes[i];
    dir.writeUInt16LE(1, pos + 4);
    dir.writeUInt16LE(32, pos + 6);
    dir.writeUInt32LE(image.length, pos + 8);
    dir.writeUInt32LE(offset, pos + 12);
    offset += image.length;
  });
  return Buffer.concat([dir, ...images]);
}

for (const [name, bytes] of [
  ["icon.png", await png(512)],
  ["apple-icon.png", await png(180, 18)],
  ["favicon.ico", await ico([16, 32, 48, 64, 128, 256])],
]) {
  const target = file("src/app/" + name);
  if (!check) await writeFile(target, bytes);
  if (!(await readFile(target)).equals(bytes)) {
    throw new Error(name + " differs from the isotype. Run node scripts/brand-icons.mjs");
  }
  console.log(name, check ? "verified" : "generated");
}
