// Genera public/logo-dark.png a partir de public/logo.png para el modo oscuro.
// Uso: node scripts/make-logo-dark.mjs
//
// El logo original es semitransparente (el violeta es #3d006f al ~64%, el negro al ~89%):
// solo se ve con sus colores sobre blanco. Acá se calcula el color que tiene cada parte
// sobre blanco, se lo vuelve opaco (manteniendo el antialiasing de los bordes) y el negro
// de la marca pasa a un blanco violáceo. Los violetas quedan iguales.
import sharp from "sharp";

const LIGHT = [244, 239, 248]; // blanco con un toque violeta
const RADIUS = 3; // vecindario para estimar la opacidad "llena" de cada parte

const { data, info } = await sharp("public/logo.png")
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { width, height } = info;

// Máximo de alpha en un vecindario (filtro separable): opacidad del interior de cada trazo.
const alpha = new Uint8Array(width * height);
for (let p = 0; p < alpha.length; p++) alpha[p] = data[p * 4 + 3];
const tmp = new Uint8Array(alpha.length);
const full = new Uint8Array(alpha.length);
for (let y = 0; y < height; y++)
  for (let x = 0; x < width; x++) {
    let m = 0;
    for (let d = -RADIUS; d <= RADIUS; d++) {
      const xx = x + d;
      if (xx >= 0 && xx < width) m = Math.max(m, alpha[y * width + xx]);
    }
    tmp[y * width + x] = m;
  }
for (let y = 0; y < height; y++)
  for (let x = 0; x < width; x++) {
    let m = 0;
    for (let d = -RADIUS; d <= RADIUS; d++) {
      const yy = y + d;
      if (yy >= 0 && yy < height) m = Math.max(m, tmp[yy * width + x]);
    }
    full[y * width + x] = m;
  }

for (let p = 0; p < alpha.length; p++) {
  const i = p * 4;
  const a = alpha[p];
  if (a === 0) continue;
  const af = Math.max(a, full[p]) / 255;
  // Color del interior del trazo sobre blanco.
  const rgb = [0, 1, 2].map((c) => data[i + c] * af + 255 * (1 - af));
  const chroma = Math.max(...rgb) - Math.min(...rgb);
  const light = (rgb[0] + rgb[1] + rgb[2]) / 3;
  // Peso "negro": gris oscuro sin color; los violetas (croma alto) no cambian.
  const w =
    Math.max(0, Math.min(1, 1 - chroma / 45)) * Math.max(0, Math.min(1, 1 - (light - 40) / 140));
  for (let c = 0; c < 3; c++) data[i + c] = Math.round(rgb[c] * (1 - w) + LIGHT[c] * w);
  data[i + 3] = Math.round((a / 255 / af) * 255); // cobertura (bordes suaves)
}

await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile("public/logo-dark.png");
console.log("public/logo-dark.png listo");
