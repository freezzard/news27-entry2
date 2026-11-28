import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const W = 1024;
const H = 1024;
const PAPER = [250, 248, 244];
const INK = [20, 20, 20];
const RED = [178, 34, 34];
const GREY = [107, 101, 96];
const LIGHT = [232, 228, 222];

const FONT: Record<string, string> = {
  A: "7e0909097e", B: "7f49494936", C: "3e41414141", D: "7f4141413e", E: "7f49494941",
  F: "7f09090901", G: "3e41494939", H: "7f0808087f", I: "41417f4141", J: "2040617f41",
  K: "7f1c224141", L: "7f40404040", M: "7f0e0c0e7f", N: "7f0204087f", O: "3e4141413e",
  P: "7f09090906", Q: "3e4151215e", R: "7f19290946", S: "4649494931", T: "01017f0101",
  U: "3f4040403f", V: "1f2040201f", W: "3f3018303f", X: "41221c2241", Y: "0304780403",
  Z: "6151494543", "0": "3e4141413e", "1": "40427f4040", "2": "6251494543", "3": "4949494936",
  "4": "0804127f10", "5": "2745454539", "6": "3e49494938", "7": "0101710d03", "8": "3649494936",
  "9": "0e4949493e", " ": "0000000000", ".": "0000400000", ",": "0040200000", ":": "0000240000",
  ";": "0040240000", "'": "0000030000", "-": "0808080808", "(": "1c22410000", ")": "000041221c",
  "%": "6313384641", "$": "242a7f0a36", "/": "4030080601", "&": "3649513176", "+": "08083e0808",
  "?": "0201590107", "!": "00005f0000", "=": "1414141414", '"': "0003000300",
};

const GLYPH: Record<string, number[]> = {};
for (const key of Object.keys(FONT)) {
  const raw = FONT[key];
  const cols: number[] = [];
  for (let i = 0; i < 10; i = i + 2) { cols.push(parseInt(raw.slice(i, i + 2), 16)); }
  GLYPH[key] = cols;
}

const buf = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i = i + 1) {
  buf[i * 3] = PAPER[0];
  buf[i * 3 + 1] = PAPER[1];
  buf[i * 3 + 2] = PAPER[2];
}

function rect(x: number, y: number, w: number, h: number, c: number[]): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.floor(x + w));
  const y1 = Math.min(H, Math.floor(y + h));
  for (let yy = y0; yy < y1; yy = yy + 1) {
    for (let xx = x0; xx < x1; xx = xx + 1) {
      const p = (yy * W + xx) * 3;
      buf[p] = c[0];
      buf[p + 1] = c[1];
      buf[p + 2] = c[2];
    }
  }
}

function disc(cx: number, cy: number, r: number, c: number[]): void {
  for (let dy = -r; dy <= r; dy = dy + 1) {
    const dx = Math.floor(Math.sqrt(r * r - dy * dy));
    rect(cx - dx, cy + dy, dx * 2 + 1, 1, c);
  }
}

function textWidth(s: string, scale: number): number {
  let total = 0;
  for (const ch of s) { total = total + 6 * scale; }
  if (total > 0) { total = total - scale; }
  return total;
}

function drawText(x: number, y: number, s: string, scale: number, c: number[]): void {
  const clean = s.toUpperCase();
  let px = Math.floor(x);
  const py = Math.floor(y);
  for (const ch of clean) {
    const cols = GLYPH[ch];
    const glyph = cols === undefined ? GLYPH[" "] : cols;
    for (let col = 0; col < 5; col = col + 1) {
      const bits = glyph[col];
      for (let row = 0; row < 7; row = row + 1) {
        if ((bits >> row) & 1) { rect(px + col * scale, py + row * scale, scale, scale, c); }
      }
    }
    px = px + 6 * scale;
  }
}

function wrap(s: string, maxW: number, scale: number, maxLines: number): string[] {
  const clean = s.toUpperCase().replace(/\s+/g, " ").trim();
  const words = clean.length === 0 ? [] : clean.split(" ");
  const lines: string[] = [];
  let cur = "";
  const perLine = Math.max(1, Math.floor(maxW / (6 * scale)));
  for (const word of words) {
    let rest = word;
    while (textWidth(rest, scale) > maxW) {
      const head = rest.slice(0, perLine);
      lines.push(head);
      rest = rest.slice(perLine);
    }
    const test = cur.length === 0 ? rest : cur + " " + rest;
    if (textWidth(test, scale) <= maxW) { cur = test; }
    if (textWidth(test, scale) > maxW) {
      if (cur.length > 0) { lines.push(cur); }
      cur = rest;
    }
  }
  if (cur.length > 0) { lines.push(cur); }
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines && kept.length > 0) {
    const last = kept[kept.length - 1];
    kept[kept.length - 1] = last.slice(0, Math.max(0, last.length - 3)) + "...";
  }
  return kept;
}

function para(x: number, y: number, s: string, maxW: number, scale: number, c: number[], leading: number, maxLines: number): number {
  const lines = wrap(s, maxW, scale, maxLines);
  for (let i = 0; i < lines.length; i = i + 1) { drawText(x, y + i * leading, lines[i], scale, c); }
  return y + lines.length * leading;
}

function rule(x: number, y: number, w: number, c: number[], thick: number): void {
  rect(x, y, w, thick, c);
}

function centre(s: string, y: number, scale: number, c: number[]): void {
  drawText((W - textWidth(s, scale)) / 2, y, s, scale, c);
}

const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n = n + 1) {
  let cc = n;
  for (let k = 0; k < 8; k = k + 1) { cc = (cc & 1) !== 0 ? 0xedb88320 ^ (cc >>> 1) : cc >>> 1; }
  CRC_TABLE[n] = cc;
}

function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i = i + 1) { c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8); }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 0);
  return Buffer.concat([head, data, tail]);
}

function writePng(path: string): void {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y = y + 1) {
    raw[y * (1 + W * 3)] = 0;
    buf.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
}

function drawShip(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, LIGHT);
  disc(x + w - 52, y + 34, 20, RED);
  rect(x, y + Math.floor(h * 0.58), w, Math.floor(h * 0.42), INK);
  rect(x + 18, y + Math.floor(h * 0.58) + 8, w - 36, 2, PAPER);
  rect(x + 30, y + Math.floor(h * 0.58) + 20, w - 70, 2, PAPER);
  rect(x + 34, y + Math.floor(h * 0.30), 150, 34, INK);
  rect(x + 44, y + Math.floor(h * 0.30) - 22, 26, 22, GREY);
  rect(x + 78, y + Math.floor(h * 0.30) - 22, 26, 22, GREY);
  rect(x + 112, y + Math.floor(h * 0.30) - 22, 26, 22, GREY);
  rect(x + 196, y + Math.floor(h * 0.30) - 46, 4, 46, INK);
  rect(x + 196, y + Math.floor(h * 0.30) - 46, 26, 12, RED);
  disc(x + 60, y + Math.floor(h * 0.30) - 34, 7, GREY);
  disc(x + 82, y + Math.floor(h * 0.30) - 46, 9, GREY);
  disc(x + 106, y + Math.floor(h * 0.30) - 60, 11, GREY);
  rect(x + 190, y + Math.floor(h * 0.30) + 34, 60, 10, INK);
  rect(x + 250, y + Math.floor(h * 0.30) + 24, 40, 20, INK);
}

const BRIEFS: string[] = [
  "Trump urges Putin to ease fighting",
  "FCC clears SpaceX 1M satellite plan",
  "HK marks year since fire killed 168",
  "Kim Jong Un wants more nukes",
  "Bank of Korea lifts rate to 3.25%",
  "EU budget talks end with no deal",
  "Thanksgiving storm cuts power",
  "Cairo tanker fire kills at least 31",
  "Israeli strikes kill 10 in Gaza",
  "Ukraine hits Russian Su-34 base",
  "Zelensky warns of new attack on grid",
  "London Tube strike disrupts capital",
  "Kenya court halts US Ebola centre",
  "Congo Ebola cases pass 12,000",
  "SpaceX seals $44B Nvidia chip deal",
  "ESA Hera surveys asteroid crater",
  "Gukesh and Sindarov draw game 2",
  "Temu agrees to change EU practices",
  "Serbia calls presidential vote",
  "India women beat Japan 4-0 in hockey",
];

rect(0, 0, W, 6, RED);
centre("THE WORLD IN ONE DAY", 26, 6, INK);
centre("FRIDAY 27 NOVEMBER 2026", 82, 2, GREY);
rule(28, 106, 300, INK, 2);
rule(696, 106, 300, INK, 2);
rule(28, 110, 968, INK, 1);

drawText(28, 126, "MIDDLE EAST / GULF OF OMAN", 2, RED);
drawText(28, 150, "US DISABLES IRAN", 5, INK);
drawText(28, 192, "BLOCKADE RUNNER", 5, INK);
para(28, 240, "US aircraft struck the stern of the Palau-flagged bulk carrier Pacific Archer in the Gulf of Oman after it left Bandar Abbas. Its propulsion was disabled and the civilian crew was unharmed. Tehran vows to break the blockade.", 620, 2, INK, 18, 5);
drawShip(668, 150, 328, 162);
drawText(668, 318, "THE M/V PACIFIC ARCHER, GULF OF OMAN", 1, GREY);
drawText(668, 344, "15", 3, RED);
drawText(740, 348, "SHIPS DISABLED", 2, INK);
drawText(668, 378, "158", 3, RED);
drawText(740, 382, "VESSELS REDIRECTED", 2, INK);
drawText(668, 410, "SINCE THE BLOCKADE BEGAN IN SPRING", 1, GREY);

rule(28, 424, 968, INK, 1);
const COLW = 306;
const COLX = [28, 359, 690];
const KICK = ["ASIA / MARKETS", "MIDDLE EAST / ENERGY", "ASIA-PACIFIC / POLITICS"];
const HEAD = ["CHINA SHARES SOAR", "HOUTHI STRIKE HALTS SAUDI REFINERY", "NZ COALITION FALLS A SEAT SHORT"];
const DECK = [
  "Shanghai +3.7%, STAR 50 +15% in the biggest rally in two years as Beijing backs state investors.",
  "One worker killed in Jazan; Brent crude jumps past $96 a barrel.",
  "The official count leaves the ruling coalition needing the Opportunity Party.",
];
for (let i = 0; i < 3; i = i + 1) {
  const cx = COLX[i];
  drawText(cx, 440, KICK[i], 2, RED);
  para(cx, 462, HEAD[i], COLW, 2, INK, 18, 2);
  para(cx, 502, DECK[i], COLW, 2, GREY, 18, 4);
}

rule(28, 592, 968, INK, 1);
const STATS: [string, string][] = [
  ["$96", "BRENT CRUDE"],
  ["+3.7%", "SHANGHAI"],
  ["+15%", "STAR 50"],
  ["+4.3%", "KOSPI"],
  ["900K", "US HOMES DARK"],
];
for (let i = 0; i < 5; i = i + 1) {
  const sx = 28 + i * 196;
  drawText(sx, 606, STATS[i][0], 3, RED);
  drawText(sx, 632, STATS[i][1], 2, INK);
  if (i < 4) { rect(sx + 178, 606, 1, 44, LIGHT); }
}
rule(28, 664, 968, INK, 1);

drawText(28, 682, "THE REST OF THE DAY", 3, INK);
drawText(760, 686, "20 STORIES", 2, RED);
rule(28, 706, 968, INK, 1);
for (let i = 0; i < 10; i = i + 1) {
  const by = 724 + i * 24;
  drawText(28, by, String(i + 1).padStart(2, "0"), 2, RED);
  para(64, by, BRIEFS[i], 434, 2, INK, 18, 1);
  drawText(526, by, String(i + 11).padStart(2, "0"), 2, RED);
  para(562, by, BRIEFS[i + 10], 434, 2, INK, 18, 1);
}
rule(28, 976, 968, INK, 1);
centre("FRIDAY 27 NOVEMBER 2026 - THE WORLD IN ONE DAY - MAKE.FUN", 992, 1, GREY);

const OUT = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(OUT, { recursive: true });
writePng(OUT + "/entry.png");
