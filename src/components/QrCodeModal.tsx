import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Maximize2, Minimize2, X } from 'lucide-react';

interface QrCodeModalProps {
  open: boolean;
  appUrl: string;
  onClose: () => void;
}

export function QrCodeModal({ open, appUrl, onClose }: QrCodeModalProps) {
  const [directToForm, setDirectToForm] = useState(false);
  const [projectionMode, setProjectionMode] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const baseUrl =
    appUrl && appUrl.startsWith('http')
      ? appUrl.replace(/\/$/, '')
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';

  const targetUrl = directToForm ? `${baseUrl}/#laisser-souvenir` : baseUrl;

  useEffect(() => {
    if (!open || !targetUrl) return;
    QRCode.toDataURL(targetUrl, {
      width: 640,
      margin: 2,
      color: {
        dark: '#701D35',
        light: '#FFF9F5',
      },
      errorCorrectionLevel: 'H',
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, targetUrl]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (projectionMode) setProjectionMode(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, projectionMode, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!targetUrl) return;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'cardio-p2-vitalia-qrcode.png';
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1F1216]/85 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="QR Code Cardio P2 vitalia"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative bg-[#FFF9F5] border border-[#D9B98C]/60 shadow-2xl overflow-y-auto transition-all ${
          projectionMode
            ? 'w-full h-full max-w-none rounded-none flex flex-col items-center justify-center p-8 text-center'
            : 'w-full max-w-xl rounded-xl p-6 sm:p-8 max-h-[92vh]'
        }`}
      >
        <div className="flex items-center justify-between gap-4 w-full max-w-lg mb-4">
          <button
            type="button"
            onClick={() => setProjectionMode((p) => !p)}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#701D35] hover:text-[#C83E55] cursor-pointer"
          >
            {projectionMode ? (
              <>
                <Minimize2 className="w-4 h-4" />
                <span>Quitter le mode projection</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" />
                <span>Projeter en grand écran</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F5DDE2]/60 text-[#701D35] flex items-center justify-center hover:bg-[#701D35] hover:text-[#FFF9F5] transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-center max-w-lg mx-auto">
          <p className="text-xs uppercase tracking-widest text-[#701D35]/70 mb-1">
            Expérience de la soirée
          </p>
          <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-[#701D35]">
            Cardio P2 vitalia
          </h3>
          <p className="mt-2 text-sm text-[#1F1216]/75">
            Scannez ce code avec votre téléphone pour déposer un souvenir ou une photo dans notre album collectif.
          </p>

          {/* QR Code Canvas */}
          <div className="mt-6 inline-block p-4 rounded-xl bg-white border border-[#D9B98C]/60 shadow-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code vers ${targetUrl}`}
                className={projectionMode ? 'w-72 h-72 sm:w-80 sm:h-80' : 'w-56 h-56'}
              />
            ) : (
              <div className="w-56 h-56 flex items-center justify-center text-xs text-[#701D35]">
                Génération du QR Code…
              </div>
            )}
          </div>

          <p className="mt-3 font-mono text-xs text-[#701D35]/80 break-all">
            {targetUrl}
          </p>

          {!projectionMode && (
            <>
              {/* Toggle destination */}
              <div className="mt-5 flex items-center justify-center gap-2 p-1 bg-[#F5DDE2]/45 rounded-lg max-w-sm mx-auto">
                <button
                  type="button"
                  onClick={() => setDirectToForm(false)}
                  className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    !directToForm ? 'bg-white text-[#701D35] shadow-sm' : 'text-[#701D35]/75'
                  }`}
                >
                  Page d’accueil
                </button>
                <button
                  type="button"
                  onClick={() => setDirectToForm(true)}
                  className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    directToForm ? 'bg-white text-[#701D35] shadow-sm' : 'text-[#701D35]/75'
                  }`}
                >
                  Direct au formulaire
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!qrDataUrl}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#FFF9F5] bg-[#701D35] hover:bg-[#531326] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Télécharger le PNG</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#701D35] border border-[#701D35]/35 hover:bg-[#F5DDE2]/40 rounded-md transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Lien copié' : 'Copier le lien'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
