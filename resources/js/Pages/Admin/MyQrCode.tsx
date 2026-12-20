import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, Printer, AlertCircle, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import axios from 'axios';
import DashboardLayout from '../../Layouts/DashboardLayout';

type MyQrData = {
  payload: string;
  name: string;
  label: string;
  position: string;
};

const TEMPLATE_PATH = '/images/student-card-template.png';
const CARD_WIDTH = 638;
const CARD_HEIGHT = 1016;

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

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

const MyQrCodeContent = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<MyQrData | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setData(null);

    axios
      .get('/api/qr/me')
      .then((res) => setData(res.data))
      .catch((err) =>
        setError(err.response?.data?.message ?? 'Failed to load your QR code.')
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (loading || error || !data?.payload) return;

    let cancelled = false;
    QRCode.toDataURL(data.payload, {
      width: 400,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((err) => console.error('Failed to generate QR code:', err));

    return () => {
      cancelled = true;
    };
  }, [data, loading, error]);

  const upperName = (data?.name || '').trim().toUpperCase();
  const rawSubtitle = data?.position || data?.label || '';
  const upperSubtitle =
    rawSubtitle && rawSubtitle !== '-'
      ? rawSubtitle.replace(/_/g, ' ').trim().toUpperCase()
      : '';

  // Dynamic sizing so long names or multiple positions fit inside the red box
  const previewNameSize =
    upperName.length > 34 ? '10.5px' : upperName.length > 24 ? '12px' : '13.5px';
  const previewSubSize =
    upperSubtitle.length > 30 ? '10px' : upperSubtitle.length > 20 ? '11px' : '12px';

  const printNameSize =
    upperName.length > 34 ? '8pt' : upperName.length > 24 ? '9pt' : '10pt';
  const printSubSize =
    upperSubtitle.length > 30 ? '7.5pt' : upperSubtitle.length > 20 ? '8pt' : '8.5pt';

  // ── Download Complete ID Card as PNG (300 DPI) ──────────────────────────────
  const handleDownload = async () => {
    if (!qrDataUrl || !data) return;
    setDownloading(true);
    try {
      const templateUrl = `${window.location.origin}${TEMPLATE_PATH}`;
      const [templateImg, qrImg] = await Promise.all([
        loadImage(templateUrl),
        loadImage(qrDataUrl),
      ]);

      const width = CARD_WIDTH;
      const height = CARD_HEIGHT;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Draw template background
      ctx.drawImage(templateImg, 0, 0, width, height);

      // 2. Draw QR code centered inside orange box
      const qrBoxX = width * 0.192;
      const qrBoxY = height * 0.182;
      const qrBoxW = width * 0.616;
      const qrBoxH = height * 0.354;
      const pad = Math.min(qrBoxW, qrBoxH) * 0.04;
      const qrSize = Math.min(qrBoxW, qrBoxH) - pad * 2;
      const qrX = qrBoxX + (qrBoxW - qrSize) / 2;
      const qrY = qrBoxY + (qrBoxH - qrSize) / 2;
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      // 3. Draw Name + Position centered inside red box
      const infoBoxX = width * 0.05;
      const infoBoxY = height * 0.604;
      const infoBoxW = width * 0.90;
      const infoBoxH = height * 0.17;
      const maxTextWidth = infoBoxW * 0.92;
      const centerX = infoBoxX + infoBoxW / 2;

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

      const link = document.createElement('a');
      link.download = `ID_Card_${data.name.replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Failed to export ID card PNG:', err);
      alert('Failed to generate ID card image. Please check that the template image exists.');
    } finally {
      setDownloading(false);
    }
  };

  // ── Print Complete ID Card (54mm × 86mm) ────────────────────────────────────
  const handlePrint = () => {
    if (!qrDataUrl || !data) return;
    const templateUrl = `${window.location.origin}${TEMPLATE_PATH}`;
    const win = window.open('', '_blank');
    if (!win) return;

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>ID Card - ${escapeHtml(upperName)}</title>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            @page { margin: 10mm; size: auto; }
            body {
              display: flex;
              justify-content: center;
              align-items: center;
              min-height: 100vh;
              background: #f3f4f6;
              font-family: 'Segoe UI', Arial, sans-serif;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .id-card {
              position: relative;
              width: 54mm;
              height: 86mm;
              background: #ffffff;
              overflow: hidden;
              box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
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
              font-size: ${printNameSize};
              font-weight: 800;
              color: #111827;
              line-height: 1.15;
              word-break: break-word;
            }
            .user-role {
              font-size: ${printSubSize};
              font-weight: 700;
              color: #1c3068;
              line-height: 1.15;
              word-break: break-word;
            }
            @media print {
              body { background: #ffffff; min-height: auto; display: block; }
              .id-card { box-shadow: none; margin: 0 auto; }
            }
          </style>
        </head>
        <body>
          <div class="id-card">
            <img src="${templateUrl}" class="template-bg" alt="ID Card Template" />
            <div class="qr-box">
              <img src="${qrDataUrl}" alt="QR Code" />
            </div>
            <div class="info-box">
              <div class="user-name">${escapeHtml(upperName)}</div>
              ${upperSubtitle ? `<div class="user-role">${escapeHtml(upperSubtitle)}</div>` : ''}
            </div>
          </div>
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
            window.onafterprint = function () {
              window.close();
            };
          </script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="max-w-2xl mx-auto"
    >
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-role">My QR Code</h2>
        <p className="text-gray-500 text-sm mt-1">
          Your personal ID card and QR code for attendance scanning
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-8 flex flex-col items-center gap-6">
          {loading && (
            <div className="w-[260px] h-[414px] flex items-center justify-center">
              <div className="w-12 h-12 border-4 border-role border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {!loading && error && (
            <div className="w-[300px] h-[300px] flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center">
                <AlertCircle size={32} className="text-red-500" />
              </div>
              <p className="text-sm text-red-500 font-medium">{error}</p>
            </div>
          )}

          {!loading && !error && data && (
            <>
              {/* Live ID Card Preview */}
              <div
                className="relative w-[260px] bg-white rounded-xl overflow-hidden shadow-lg border border-gray-200 select-none"
                style={{ aspectRatio: '54 / 86' }}
              >
                <img
                  src={TEMPLATE_PATH}
                  alt="ID Card Template"
                  className="absolute inset-0 w-full h-full object-fill block"
                />

                {/* Orange Box: QR Code */}
                <div
                  className="absolute flex items-center justify-center p-1.5"
                  style={{ top: '18.2%', left: '19.2%', width: '61.6%', height: '35.4%' }}
                >
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt="QR Code"
                      className="max-w-full max-h-full w-auto h-auto block"
                    />
                  )}
                </div>

                {/* Red Box: Name & Position */}
                <div
                  className="absolute flex flex-col items-center justify-center text-center px-2 gap-1 overflow-hidden"
                  style={{ top: '60.4%', left: '5%', width: '90%', height: '17%' }}
                >
                  <span
                    className="font-extrabold text-gray-900 leading-tight break-words line-clamp-2"
                    style={{ fontSize: previewNameSize }}
                  >
                    {upperName}
                  </span>
                  {upperSubtitle && (
                    <span
                      className="font-bold text-[#1c3068] leading-tight break-words line-clamp-2"
                      style={{ fontSize: previewSubSize }}
                    >
                      {upperSubtitle}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-3 w-full max-w-sm">
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={!qrDataUrl}
                  className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-6 py-3 bg-white text-role border border-gray-200 rounded-xl font-bold hover:bg-gray-50 transition-all text-sm shadow-sm disabled:opacity-50"
                >
                  <Printer size={18} /> Print Card
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!qrDataUrl || downloading}
                  className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-6 py-3 bg-role text-white rounded-xl font-bold hover:bg-role-dark transition-all text-sm shadow-lg shadow-blue-900/20 transform hover:-translate-y-0.5 disabled:opacity-50"
                >
                  <Download size={18} /> {downloading ? 'Saving...' : 'Download PNG'}
                </button>
              </div>

              <div className="w-full mt-2 p-4 bg-blue-50/50 rounded-xl border border-blue-100">
                <div className="flex items-start gap-3">
                  <QrCode size={20} className="text-role mt-0.5 flex-shrink-0" />
                  <div className="text-xs text-gray-500 space-y-1">
                    <p className="font-bold text-gray-600">How to use your QR code:</p>
                    <p>• Show this QR code to the scanner during check-in / check-out.</p>
                    <p>• You can also download or print your ID card for easier access.</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default function MyQrCode() {
  return (
    <DashboardLayout activePageId="my-qr-code">
      <MyQrCodeContent />
    </DashboardLayout>
  );
}