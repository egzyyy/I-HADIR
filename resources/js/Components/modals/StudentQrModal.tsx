import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';

interface StudentQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  icNumber: string;
  className: string;
  UserType?: string;
}

const TEMPLATE_PATH = '/images/student-card-template.png';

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

export const StudentQrModal = ({
  isOpen,
  onClose,
  studentName,
  icNumber,
  className,
  UserType,
}: StudentQrModalProps) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  const normalizedType = (UserType || 'student').toLowerCase();
  const userTypeLabel =
    normalizedType.charAt(0).toUpperCase() + normalizedType.slice(1);
  const subtitleLabel = normalizedType === 'student' ? 'Class' : 'Position';

  const upperName = (studentName || '').trim().toUpperCase();
  const upperSubtitle = (className && className !== '-' ? className : '').trim().toUpperCase();

  // Dynamic sizing for preview & print so long names or multiple positions stay inside the red box
  const previewNameSize =
    upperName.length > 34 ? '10px' : upperName.length > 24 ? '11.5px' : '13px';
  const previewSubSize =
    upperSubtitle.length > 30 ? '9.5px' : upperSubtitle.length > 20 ? '10.5px' : '11.5px';

  const printNameSize =
    upperName.length > 34 ? '8pt' : upperName.length > 24 ? '9pt' : '10pt';
  const printSubSize =
    upperSubtitle.length > 30 ? '7.5pt' : upperSubtitle.length > 20 ? '8pt' : '8.5pt';

  useEffect(() => {
    if (!isOpen || !icNumber) return;

    let cancelled = false;
    QRCode.toDataURL(icNumber, {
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
  }, [isOpen, icNumber]);

  if (!isOpen) return null;

  const loadImage = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  // ── Download Complete ID Card as PNG ────────────────────────────────────────
  const handleDownload = async () => {
    if (!qrDataUrl) return;
    setDownloading(true);
    try {
      const templateUrl = `${window.location.origin}${TEMPLATE_PATH}`;
      const [templateImg, qrImg] = await Promise.all([
        loadImage(templateUrl),
        loadImage(qrDataUrl),
      ]);

      const width = templateImg.naturalWidth || 640;
      const height = templateImg.naturalHeight || 1019;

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

      // 3. Draw Name + Class/Position centered inside red box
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
      link.download = `ID_Card_${userTypeLabel}_${icNumber}_${studentName.replace(/\s+/g, '_')}.png`;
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
    if (!qrDataUrl) return;
    const templateUrl = `${window.location.origin}${TEMPLATE_PATH}`;
    const win = window.open('', '_blank');
    if (!win) return;

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${userTypeLabel} ID Card - ${upperName}</title>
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
              <div class="user-name">${upperName}</div>
              ${upperSubtitle ? `<div class="user-role">${upperSubtitle}</div>` : ''}
            </div>
          </div>
          <script>
            window.onload = function () {
              setTimeout(function () {
                window.print();
              }, 300);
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
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <div>
            <h3 className="text-lg font-bold text-role">{userTypeLabel} ID Card</h3>
            <p className="text-gray-400 text-xs mt-0.5">
              IC: {icNumber} &bull; {subtitleLabel}: {className || '-'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-200 rounded-full transition-colors text-gray-500"
          >
            <X size={20} />
          </button>
        </div>

        {/* Live ID Card Preview */}
        <div className="p-6 flex flex-col items-center gap-5 bg-gray-50/40">
          <div
            className="relative w-[240px] bg-white rounded-lg overflow-hidden shadow-lg border border-gray-200 select-none"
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

            {/* Red Box: Name & Class / Position */}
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
          <div className="w-full grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!qrDataUrl}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-role border border-gray-200 rounded-lg font-bold hover:bg-gray-50 transition-all text-sm shadow-sm disabled:opacity-50"
            >
              <Printer size={16} /> Print Card
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!qrDataUrl || downloading}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-role text-white rounded-lg font-bold hover:bg-role-dark transition-all text-sm shadow-lg shadow-blue-900/20 disabled:opacity-50"
            >
              <Download size={16} /> {downloading ? 'Saving...' : 'Download PNG'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};