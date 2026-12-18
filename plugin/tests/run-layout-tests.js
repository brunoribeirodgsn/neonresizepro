/**
 * Testes do Layout Planner — simula PSDs reais e gera prévias SVG.
 * Uso: node plugin/tests/run-layout-tests.js [pastaSaidaSVG]
 */
const fs = require("fs");
const path = require("path");
const P = require("../layout-planner.js");

const outDir = process.argv[2] || path.join(__dirname, "out");
fs.mkdirSync(outDir, { recursive: true });

const PRESETS = [
  { label: "1x1", w: 1080, h: 1080 },
  { label: "4x5", w: 1080, h: 1350 },
  { label: "4x3", w: 1440, h: 1080 },
  { label: "9x16", w: 1080, h: 1920 },
  { label: "16x9", w: 1920, h: 1080 },
];

const b = (left, top, width, height) => ({ left, top, width, height });

const SCENARIOS = [
  {
    name: "story-e-hoje",
    srcW: 1080,
    srcH: 1920,
    units: [
      { key: "bg", name: "Fundo gradiente", box: b(0, 0, 1080, 1920), isBackground: true },
      { key: "triTL", name: "Triângulo", box: b(-80, -60, 360, 420) },
      { key: "triTR", name: "Triângulo", box: b(840, -40, 320, 380) },
      { key: "triML", name: "Triângulo", box: b(-60, 640, 230, 300) },
      { key: "triMR", name: "Triângulo", box: b(900, 560, 240, 300) },
      { key: "logos", name: "MR.DAN | DIAS", box: b(380, 150, 320, 50) },
      { key: "title", name: "É HOJE", box: b(300, 230, 480, 170) },
      { key: "date1", name: "19.12 Lavras", box: b(130, 450, 340, 250) },
      { key: "date2", name: "12.12 São Paulo", box: b(580, 450, 380, 250) },
      { key: "people", name: "Pessoas (recorte)", box: b(0, 980, 1080, 940) },
    ],
  },
  {
    name: "feed-quadrado",
    srcW: 1080,
    srcH: 1080,
    units: [
      { key: "bg", name: "Foto fundo", box: b(0, 0, 1080, 1080), isBackground: true },
      { key: "logo", name: "Logo", box: b(60, 60, 200, 80) },
      { key: "title", name: "Título", box: b(140, 220, 800, 200) },
      { key: "photo", name: "Foto produto", box: b(260, 460, 560, 560) },
      { key: "price", name: "Preço", box: b(820, 880, 220, 140) },
      { key: "site", name: "@perfil", box: b(60, 1000, 300, 40) },
    ],
  },
  {
    name: "banner-16x9",
    srcW: 1920,
    srcH: 1080,
    units: [
      { key: "bg", name: "Fundo", box: b(0, 0, 1920, 1080), isBackground: true },
      { key: "person", name: "Pessoa", box: b(1100, 120, 760, 960) },
      { key: "title", name: "Título", box: b(120, 260, 860, 260) },
      { key: "sub", name: "Subtítulo", box: b(120, 560, 700, 90) },
      { key: "cta", name: "Botão", box: b(120, 720, 360, 100) },
      { key: "logo", name: "Logo", box: b(120, 80, 220, 70) },
    ],
  },
];

const COLORS = ["#00d4ff", "#ff4fa3", "#ffd23f", "#7cff6b", "#b48cff", "#ff8a3d", "#3dffd8", "#ff5c5c", "#9ad0ff"];

function svgFrame(title, w, h, boxes, bgColor) {
  const H = 300;
  const k = H / h;
  const W = w * k;
  let s = `<g><text x="0" y="14" fill="#cfe8ff" font-size="12" font-family="Segoe UI, sans-serif">${title}</text>`;
  s += `<svg x="0" y="22" width="${W}" height="${H}" viewBox="0 0 ${w} ${h}" overflow="hidden">`;
  s += `<rect x="0" y="0" width="${w}" height="${h}" fill="${bgColor}"/>`;
  boxes.forEach((bx, i) => {
    const c = COLORS[i % COLORS.length];
    s += `<rect x="${bx.left}" y="${bx.top}" width="${bx.width}" height="${bx.height}" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="${4 / k / 2}"/>`;
    s += `<text x="${bx.left + 8}" y="${bx.top + 28 / k / 2 + 8}" fill="#ffffff" font-size="${13 / k}" font-family="Segoe UI, sans-serif">${bx.name}</text>`;
  });
  s += `</svg></g>`;
  return { svg: s, width: W, height: H + 22 };
}

let failures = 0;
const report = [];

for (const sc of SCENARIOS) {
  for (const pr of PRESETS) {
    const plan = P.planLayout({ srcW: sc.srcW, srcH: sc.srcH, dstW: pr.w, dstH: pr.h, units: sc.units });

    // Asserções: nada que estava dentro sai, nenhuma sobreposição nova
    const content = sc.units.filter((u) => !u.isBackground);
    const problems = [];
    for (const u of content) {
      if (P.insideCanvas(u.box, sc.srcW, sc.srcH) && !P.insideCanvas(plan.targets[u.key], pr.w, pr.h)) {
        problems.push(`${u.name} saiu da arte`);
      }
    }
    for (let i = 0; i < content.length; i++) {
      for (let j = i + 1; j < content.length; j++) {
        const a = content[i];
        const c = content[j];
        if (!P.boxesOverlap(a.box, c.box) && P.boxesOverlap(plan.targets[a.key], plan.targets[c.key])) {
          problems.push(`${a.name} sobrepôs ${c.name}`);
        }
      }
    }
    // Fundo precisa cobrir 100% da tela destino
    for (const u of sc.units.filter((x) => x.isBackground)) {
      const t = plan.targets[u.key];
      if (t.left > 1 || t.top > 1 || t.left + t.width < pr.w - 1 || t.top + t.height < pr.h - 1) {
        problems.push(`${u.name} não cobre a tela`);
      }
    }

    const ok = problems.length === 0;
    if (!ok) failures++;
    report.push(
      `${ok ? "OK  " : "FAIL"} ${sc.name} -> ${pr.label} | escala ${(plan.scale * 100).toFixed(1)}% (boost x${plan.boost.toFixed(2)})${ok ? "" : " | " + problems.join("; ")}`
    );

    // Gera SVG antes/depois
    const before = svgFrame(
      `Original ${sc.srcW}×${sc.srcH}`,
      sc.srcW,
      sc.srcH,
      content.map((u) => ({ ...u.box, name: u.name })),
      "#123a52"
    );
    const after = svgFrame(
      `${pr.label.replace("x", ":")} ${pr.w}×${pr.h}  (escala ${(plan.scale * 100).toFixed(0)}%)`,
      pr.w,
      pr.h,
      content.map((u) => ({ ...plan.targets[u.key], name: u.name })),
      "#123a52"
    );
    const totalW = before.width + 40 + after.width;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW + 20}" height="${before.height + 20}" style="background:#05080f">
<rect width="100%" height="100%" fill="#05080f"/>
<g transform="translate(10,10)">${before.svg}</g>
<g transform="translate(${before.width + 50},10)">${after.svg}</g>
</svg>`;
    fs.writeFileSync(path.join(outDir, `${sc.name}__${pr.label}.svg`), svg);
  }
}

console.log(report.join("\n"));
console.log(`\n${failures === 0 ? "TODOS OS TESTES PASSARAM" : failures + " FALHA(S)"}`);
process.exit(failures === 0 ? 0 : 1);
