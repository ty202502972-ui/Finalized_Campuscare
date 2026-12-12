// pdfLite.js — tiny dependency-free PDF writer (A4 landscape, Helvetica, one table).
// Text is limited to Latin characters; anything else prints as "?".

const W = 842;
const H = 595;
const M = 36;

const clean = (s) =>
  String(s ?? '')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/([\\()])/g, '\\$1');

// Helvetica averages roughly half the font size per character.
const fit = (s, width, size) => {
  const str = String(s ?? '');
  const max = Math.max(1, Math.floor(width / (size * 0.5)));
  return str.length > max ? str.slice(0, Math.max(1, max - 1)) + '...' : str;
};

export function buildPdf({ heading, title, generated, info, summary, columns, rows }) {
  const pages = [];
  let ops = [];
  let y = 0;

  const text = (s, x, top, size = 9, bold = false, color = '0.1 0.1 0.12') =>
    ops.push(`BT ${color} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${H - top} Td (${clean(s)}) Tj ET`);
  const rect = (x, top, w, h, color) => ops.push(`${color} rg ${x} ${H - top - h} ${w} ${h} re f`);
  const newPage = () => {
    if (ops.length) pages.push(ops);
    ops = [];
    y = M;
  };

  newPage();
  rect(0, 0, W, 64, '0.49 0.04 0.15');
  text(heading, M, 28, 14, true, '1 1 1');
  text(`${title}   |   Generated ${generated}`, M, 48, 10, false, '1 0.88 0.9');
  y = 90;

  info.forEach(([k, v]) => {
    text(`${k}:`, M, y, 9, true);
    text(fit(v, W - M * 2 - 110, 9), M + 110, y, 9);
    y += 14;
  });
  y += 8;

  const boxW = (W - M * 2 - 12 * (summary.length - 1)) / summary.length;
  summary.forEach(([label, value], i) => {
    const x = M + i * (boxW + 12);
    rect(x, y, boxW, 46, '0.96 0.96 0.97');
    text(label.toUpperCase(), x + 10, y + 16, 7, true, '0.42 0.45 0.5');
    text(String(value), x + 10, y + 36, 15, true, '0.49 0.04 0.15');
  });
  y += 66;

  const total = columns.reduce((a, c) => a + c.w, 0);
  const cols = columns.map((c) => ({ ...c, width: ((W - M * 2) * c.w) / total }));

  const header = () => {
    rect(M, y - 11, W - M * 2, 18, '0.49 0.04 0.15');
    let x = M;
    cols.forEach((c) => {
      text(c.label, x + 5, y + 1, 8, true, '1 1 1');
      x += c.width;
    });
    y += 20;
  };

  header();
  rows.forEach((row, i) => {
    if (y > H - M - 20) {
      newPage();
      header();
    }
    if (i % 2) rect(M, y - 10, W - M * 2, 16, '0.975 0.975 0.98');
    let x = M;
    cols.forEach((c) => {
      text(fit(row[c.key], c.width - 10, 8), x + 5, y + 1, 8);
      x += c.width;
    });
    y += 16;
  });
  pages.push(ops);

  // Footers (page n of N)
  pages.forEach((p, i) => {
    p.push(`BT 0.45 0.45 0.5 rg /F1 8 Tf ${M} 18 Td (CampusCare - Confidential administrative report) Tj ET`);
    p.push(`BT 0.45 0.45 0.5 rg /F1 8 Tf ${W - M - 60} 18 Td (Page ${i + 1} of ${pages.length}) Tj ET`);
  });

  const objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((p, i) => {
    const content = p.join('\n');
    objs[5 + i * 2] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
    objs[6 + i * 2] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${5 + i * 2} 0 R ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`;
  });

  const n = objs.length - 1;
  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 1; i <= n; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${n + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= n; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${n + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return new Blob([bytes], { type: 'application/pdf' });
}
