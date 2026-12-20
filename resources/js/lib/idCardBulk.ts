import QRCode from 'qrcode';

export interface BulkQrUser {
  id: number | string;
  name: string;
  ic_number: string;
  roleLabel: string;
}

const TEMPLATE_PATH = '/images/student-card-template.png';

// 300 DPI for a standard 54mm × 86mm CR80 portrait ID card
const CARD_WIDTH = 638;
const CARD_HEIGHT = 1016;
const YIELD_EVERY = 5;

const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// ─── Zero-Dependency ZIP Builder (STORE mode — ideal for PNGs) ────────────────
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipBlob(files: { name: string; data: Uint8Array }[]): Blob {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(now.getFullYear(), 1980) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const data = file.data;
    const crc = crc32(data);

    // Local File Header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);

  // End of Central Directory (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
}

// ─── Canvas & Text Helpers ────────────────────────────────────────────────────
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const testLine = `${current} ${words[i]}`;
    if (ctx.measureText(testLine).width <= maxWidth) {
      current = testLine;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── 1. Bulk Download as ZIP (Optimized) ──────────────────────────────────────
export async function downloadBulkQrZip(
  users: BulkQrUser[],
  zipFilename: string,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const validUsers = users.filter((u) => u.ic_number && u.ic_number !== '-');
  if (validUsers.length === 0) {
    alert('No users with valid IC numbers found to generate QR cards.');
    return;
  }

  const templateUrl = `${window.location.origin}${TEMPLATE_PATH}`;
  const templateImg = await loadImage(templateUrl);

  const width = CARD_WIDTH;
  const height = CARD_HEIGHT;

  // Pre-scale the template image once into an offscreen canvas
  const templateCanvas = document.createElement('canvas');
  templateCanvas.width = width;
  templateCanvas.height = height;
  const templateCtx = templateCanvas.getContext('2d');
  if (!templateCtx) return;
  templateCtx.drawImage(templateImg, 0, 0, width, height);

  // Main card canvas (reused across all users)
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Reusable offscreen QR canvas (no base64 + Image decode per user)
  const qrCanvas = document.createElement('canvas');

  // Pre-calculate box coordinates once
  const qrBoxX = width * 0.192;
  const qrBoxY = height * 0.182;
  const qrBoxW = width * 0.616;
  const qrBoxH = height * 0.354;
  const pad = Math.min(qrBoxW, qrBoxH) * 0.04;
  const qrSize = Math.round(Math.min(qrBoxW, qrBoxH) - pad * 2);
  const qrX = qrBoxX + (qrBoxW - qrSize) / 2;
  const qrY = qrBoxY + (qrBoxH - qrSize) / 2;

  const infoBoxX = width * 0.05;
  const infoBoxY = height * 0.604;
  const infoBoxW = width * 0.90;
  const infoBoxH = height * 0.17;
  const maxTextWidth = infoBoxW * 0.92;
  const centerX = infoBoxX + infoBoxW / 2;

  const zipFiles: { name: string; data: Uint8Array }[] = [];
  const usedNames = new Set<string>();

  for (let i = 0; i < validUsers.length; i++) {
    const u = validUsers[i];
    const upperName = (u.name || '').trim().toUpperCase();
    const upperSubtitle =
      u.roleLabel && u.roleLabel !== '-' ? u.roleLabel.trim().toUpperCase() : '';

    // 1. Render QR directly onto reusable offscreen canvas
    await QRCode.toCanvas(qrCanvas, u.ic_number, {
      width: qrSize,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#ffffff' },
    });

    // 2. Blit pre-scaled template + QR onto card canvas
    ctx.drawImage(templateCanvas, 0, 0);
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    // 3. Draw Name + Class/Position centered inside red box
    const namePx = Math.round(
      width * (upperName.length > 34 ? 0.042 : upperName.length > 24 ? 0.047 : 0.052)
    );
    const subPx = Math.round(
      width * (upperSubtitle.length > 30 ? 0.036 : upperSubtitle.length > 20 ? 0.04 : 0.044)
    );

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `800 ${namePx}px "Segoe UI", Arial, sans-serif`;
    const nameLines = wrapCanvasText(ctx, upperName, maxTextWidth).slice(0, 2);

    ctx.font = `700 ${subPx}px "Segoe UI", Arial, sans-serif`;
    const subLines = upperSubtitle
      ? wrapCanvasText(ctx, upperSubtitle, maxTextWidth).slice(0, 2)
      : [];

    const nameLineH = namePx * 1.18;
    const subLineH = subPx * 1.15;
    const sectionGap = subLines.length > 0 ? height * 0.012 : 0;
    const totalBlockH =
      nameLines.length * nameLineH + sectionGap + subLines.length * subLineH;

    let cursorY = infoBoxY + (infoBoxH - totalBlockH) / 2 + nameLineH / 2;

    ctx.fillStyle = '#111827';
    ctx.font = `800 ${namePx}px "Segoe UI", Arial, sans-serif`;
    nameLines.forEach((line) => {
      ctx.fillText(line, centerX, cursorY);
      cursorY += nameLineH;
    });

    if (subLines.length > 0) {
      cursorY = cursorY - nameLineH / 2 + sectionGap + subLineH / 2;
      ctx.fillStyle = '#1c3068';
      ctx.font = `700 ${subPx}px "Segoe UI", Arial, sans-serif`;
      subLines.forEach((line) => {
        ctx.fillText(line, centerX, cursorY);
        cursorY += subLineH;
      });
    }

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    if (pngBlob) {
      const safeName = (u.name || `user_${u.id}`)
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const safeIc = u.ic_number.replace(/[^a-zA-Z0-9]+/g, '');
      let filename = `${safeName}_${safeIc}.png`;
      if (usedNames.has(filename)) {
        filename = `${safeName}_${safeIc}_${i + 1}.png`;
      }
      usedNames.add(filename);

      zipFiles.push({
        name: filename,
        data: new Uint8Array(await pngBlob.arrayBuffer()),
      });
    }

    onProgress?.(i + 1, validUsers.length);

    if ((i + 1) % YIELD_EVERY === 0) {
      await yieldToBrowser();
    }
  }

  const zipBlob = createZipBlob(zipFiles);
  const url = URL.createObjectURL(zipBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = zipFilename.endsWith('.zip') ? zipFilename : `${zipFilename}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ─── 2. Bulk Print on Multi-Page A4 (9 Cards per Page, 54mm × 86mm each) ──────
export async function printBulkQrCards(
  users: BulkQrUser[],
  title: string,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const validUsers = users.filter((u) => u.ic_number && u.ic_number !== '-');
  if (validUsers.length === 0) {
    alert('No users with valid IC numbers found to print QR cards.');
    return;
  }

  const templateUrl = `${window.location.origin}${TEMPLATE_PATH}`;
  const cards: { name: string; subtitle: string; qrDataUrl: string }[] = [];

  // Reusable offscreen canvas for fast QR generation
  const qrCanvas = document.createElement('canvas');

  for (let i = 0; i < validUsers.length; i++) {
    const u = validUsers[i];
    await QRCode.toCanvas(qrCanvas, u.ic_number, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#ffffff' },
    });

    cards.push({
      name: (u.name || '').trim().toUpperCase(),
      subtitle: u.roleLabel && u.roleLabel !== '-' ? u.roleLabel.trim().toUpperCase() : '',
      qrDataUrl: qrCanvas.toDataURL('image/png'),
    });

    onProgress?.(i + 1, validUsers.length);

    if ((i + 1) % YIELD_EVERY === 0) {
      await yieldToBrowser();
    }
  }

  // Group into A4 pages of 9 cards (3 columns × 3 rows)
  const pagesHtml: string[] = [];
  const CARDS_PER_PAGE = 9;

  for (let p = 0; p < cards.length; p += CARDS_PER_PAGE) {
    const pageCards = cards.slice(p, p + CARDS_PER_PAGE);
    const cardsHtml = pageCards
      .map((card) => {
        const nameSize =
          card.name.length > 34 ? '8pt' : card.name.length > 24 ? '9pt' : '10pt';
        const subSize =
          card.subtitle.length > 30 ? '7.5pt' : card.subtitle.length > 20 ? '8pt' : '8.5pt';

        return `
          <div class="id-card">
            <img src="${templateUrl}" class="template-bg" alt="" />
            <div class="qr-box">
              <img src="${card.qrDataUrl}" alt="QR" />
            </div>
            <div class="info-box">
              <div class="user-name" style="font-size:${nameSize}">${escapeHtml(card.name)}</div>
              ${
                card.subtitle
                  ? `<div class="user-role" style="font-size:${subSize}">${escapeHtml(card.subtitle)}</div>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    pagesHtml.push(`<div class="a4-page">${cardsHtml}</div>`);
  }

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtml(title)}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          @page {
            size: A4 portrait;
            margin: 0;
          }
          body {
            background: #e5e7eb;
            font-family: 'Segoe UI', Arial, sans-serif;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .a4-page {
            width: 210mm;
            height: 297mm;
            margin: 8mm auto;
            padding: 13mm 15mm;
            background: #ffffff;
            display: grid;
            grid-template-columns: repeat(3, 54mm);
            grid-template-rows: repeat(3, 86mm);
            column-gap: 9mm;
            row-gap: 6mm;
            justify-content: center;
            align-content: start;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
            page-break-after: always;
            break-after: page;
          }
          .a4-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          .id-card {
            position: relative;
            width: 54mm;
            height: 86mm;
            background: #ffffff;
            overflow: hidden;
            border: 0.25mm dashed #d1d5db;
            break-inside: avoid;
          }
          .template-bg {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: fill;
            display: block;
          }
          .qr-box {
            position: absolute;
            top: 18.2%;
            left: 19.2%;
            width: 61.6%;
            height: 35.4%;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1.5mm;
          }
          .qr-box img {
            max-width: 100%;
            max-height: 100%;
            width: auto;
            height: auto;
            display: block;
          }
          .info-box {
            position: absolute;
            top: 60.4%;
            left: 5%;
            width: 90%;
            height: 17%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 1mm 2mm;
            gap: 1.2mm;
            overflow: hidden;
          }
          .user-name {
            font-weight: 800;
            color: #111827;
            line-height: 1.15;
            word-break: break-word;
          }
          .user-role {
            font-weight: 700;
            color: #1c3068;
            line-height: 1.15;
            word-break: break-word;
          }
          @media print {
            body { background: #ffffff; }
            .a4-page {
              margin: 0;
              box-shadow: none;
            }
          }
        </style>
      </head>
      <body>
        ${pagesHtml.join('')}
        <script>
          window.onload = function () {
            const imgs = Array.from(document.images);
            Promise.all(
              imgs.map(img =>
                img.complete
                  ? Promise.resolve()
                  : new Promise(r => { img.onload = r; img.onerror = r; })
              )
            ).then(() => {
              setTimeout(() => window.print(), 300);
            });
          };
        </script>
      </body>
    </html>
  `;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}