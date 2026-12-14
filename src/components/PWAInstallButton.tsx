import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundEngine } from '../utils/soundEngine';
import { BrandLogo } from './BrandLogo';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const shareUrl = typeof window !== 'undefined' ? window.location.origin + '/' : '';
  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!showGuide || !shareUrl) return;
    let active = true;
    QRCode.toDataURL(shareUrl, {
      width: 220,
      margin: 2,
      color: {
        dark: '#0B111B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [showGuide, shareUrl]);

  // Suppress button when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleCopyLink = async () => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(shareUrl || window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted inside some preview iframes
    }
  };

  const handleShareLink = async () => {
    soundEngine.playClick();
    if (!canWebShare) {
      await handleCopyLink();
      return;
    }
    try {
      await navigator.share({
        title: 'Football Imperialism',
        text: 'Install Football Imperialism on your Android phone or tablet:',
        url: shareUrl || window.location.href,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  // Direct 1-tap native Android / Chromium install prompt when available
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          void install();
        }}
        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border border-emerald-400/40 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer shadow-sm"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{isAndroid ? 'Install on Android' : 'Install App'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setShowGuide(true);
        }}
        title={isIOS ? 'Install on iPhone / iPad' : 'Install on Android phone or tablet'}
        className="px-3.5 py-2 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/75 text-emerald-300 text-xs font-semibold border border-emerald-500/40 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5" />
        <span>{isIOS ? 'Install on iOS' : 'Install on Android'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111A2B] border border-white/15 shadow-2xl p-6 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <BrandLogo size={46} rounded="xl" className="shadow-md border-amber-400/45" />
                <div>
                  <h2
                    id="pwa-install-title"
                    className="font-display text-2xl font-extrabold text-white tracking-wide"
                  >
                    {isIOS ? 'Install on iPhone / iPad' : 'Install on Android'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Full-screen app icon · Works offline · No sideloading needed
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowGuide(false);
                }}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scannable QR Code for instant install on any phone or tablet */}
            {!isAndroid && !isIOS && qrDataUrl && (
              <div className="flex flex-col items-center gap-2.5 rounded-xl bg-[#0B111B] border border-white/10 p-4 text-center">
                <div className="bg-white p-2.5 rounded-xl shadow-lg">
                  <img
                    src={qrDataUrl}
                    alt="QR code to install Football Imperialism on Android"
                    width={176}
                    height={176}
                    className="block rounded-md"
                  />
                </div>
                <p className="text-xs text-slate-300 leading-relaxed max-w-xs">
                  Point any Android phone or tablet camera at this QR code, open the link in <strong className="text-white">Chrome</strong>, and tap <strong className="text-emerald-300">Install on Android</strong>.
                </p>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <strong className="text-white">Share</strong> button in Safari.
                </li>
                <li>
                  Tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-white">Add</strong> to install Football Imperialism with its full-screen icon.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  Scan the QR code above (or open the link in <strong className="text-white">Google Chrome</strong> on the Android device).
                </li>
                <li>
                  Tap <strong className="text-white">Install on Android</strong> (or Chrome&apos;s <strong className="text-white">⋮ menu → Install app</strong>).
                </li>
                <li>
                  Tap <strong className="text-white">Install</strong>—it installs as a real standalone Android app in the app drawer and works offline.
                </li>
              </ol>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyLink();
                  }}
                  className="px-3.5 py-2.5 rounded-lg bg-[#1A263D] hover:bg-[#233250] text-amber-300 text-xs font-semibold border border-amber-400/30 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
                </button>
                {canWebShare && (
                  <button
                    type="button"
                    onClick={() => {
                      void handleShareLink();
                    }}
                    className="px-3.5 py-2.5 rounded-lg bg-[#1A263D] hover:bg-[#233250] text-slate-200 text-xs font-semibold border border-white/15 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowGuide(false);
                }}
                className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
