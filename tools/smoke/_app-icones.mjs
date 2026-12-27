// Gera os ícones do Flow instalado como app (#62) em assets/: 192 e 512 (purpose any, cantos arredondados),
// 512 maskable (fundo até a borda, desenho dentro da zona segura de 80%) e 180 do iPhone (apple-touch-icon, sem transparência).
// O desenho é um "F" geométrico nas cores da marca (azul #1D3573, dourado #A48A57). Para mudar o ícone, mude o SVG daqui e rode:
//
//   node tools/smoke/_app-icones.mjs   (o playwright mora em tools/smoke/node_modules)
import { chromium } from "playwright";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ASSETS = resolve(dirname(fileURLToPath(import.meta.url)), "../../assets");

// escala = tamanho do F em relação ao ícone; raio = cantos (0 = até a borda)
const svg = ({ escala, raio }) => {
  const s = escala, c = 256, t = (v) => (c + (v - c) * s).toFixed(1);
  const r = (x, y, w, h, cor) => `<rect x="${t(x)}" y="${t(y)}" width="${(w * s).toFixed(1)}" height="${(h * s).toFixed(1)}" rx="${(10 * s).toFixed(1)}" fill="${cor}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#234180"/><stop offset=".55" stop-color="#1D3573"/><stop offset="1" stop-color="#16294F"/></linearGradient></defs>
  <rect width="512" height="512" rx="${raio}" fill="url(#g)"/>
  ${r(170, 120, 66, 272, "#FFFFFF")}${r(170, 120, 182, 62, "#FFFFFF")}${r(170, 228, 146, 56, "#A48A57")}
</svg>`;
};

const ICONES = [
  { arq: "app-icone-512.png", px: 512, escala: 1, raio: 112, transp: true },
  { arq: "app-icone-192.png", px: 192, escala: 1, raio: 112, transp: true },
  { arq: "app-icone-maskable-512.png", px: 512, escala: 0.78, raio: 0, transp: false },
  { arq: "app-icone-180.png", px: 180, escala: 0.9, raio: 0, transp: false },
];

const nav = await chromium.launch();
const pag = await nav.newPage();
for (const i of ICONES) {
  await pag.setViewportSize({ width: i.px, height: i.px });
  await pag.setContent(`<html><body style="margin:0;background:transparent">${svg(i).replace('width="512" height="512"', `width="${i.px}" height="${i.px}"`)}</body></html>`);
  await pag.locator("svg").screenshot({ path: join(ASSETS, i.arq), omitBackground: i.transp });
  console.log("ícone:", i.arq);
}
await nav.close();
