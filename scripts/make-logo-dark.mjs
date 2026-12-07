// Genera public/logo-oscuro.png (logo para modo oscuro) a partir del logo oficial
// assets/logo-dark.jpg (blanco y violeta sobre fondo negro).
// Uso: node scripts/make-logo-dark.mjs
//
// El fondo negro pasa a transparente. Cada píxel se toma como una mezcla entre el negro
// y el color del trazo (blanco o violeta): la opacidad sale de cuánto se aleja del negro,
// tomando como referencia el brillo del violeta (#835ca3) o del blanco según lo saturado
// que sea el píxel. Así el violeta queda opaco y los bordes conservan el antialiasing.
import sharp from "sharp";

const VIOLET_MAX = 163; // canal más alto de #835ca3
const VIOLET_SAT = (163 - 92) / 163; // saturación de #835ca3
const WIDTH = 1200;

const { data, info } = await sharp("assets/logo-dark.jpg")
  .trim({ background: "#000000", threshold: 30 })
  .resize({ width: WIDTH })
  .raw()
  .toBuffer({ resolveWithObject: true });

const out = Buffer.alloc(info.width * info.height * 4);
for (let p = 0; p < info.width * info.height; p++) {
  const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
  const max = Math.max(r, g, b);
  const o = p * 4;
  if (max < 10) continue; // fondo (y ruido del JPG): transparente
  const sat = (max - Math.min(r, g, b)) / max;
  const s = Math.min(1, sat / VIOLET_SAT);
  const ref = 255 - s * (255 - VIOLET_MAX);
  const a = Math.min(1, max / ref);
  out[o] = Math.min(255, Math.round(r / a));
  out[o + 1] = Math.min(255, Math.round(g / a));
  out[o + 2] = Math.min(255, Math.round(b / a));
  out[o + 3] = Math.round(a * 255);
}

await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
  .png({ compressionLevel: 9 })
  .toFile("public/logo-oscuro.png");
console.log(`public/logo-oscuro.png listo (${info.width}x${info.height})`);
