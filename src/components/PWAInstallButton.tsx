import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundEngine } from '../utils/soundEngine';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Suppress button when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleCopyLink = async () => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted inside some preview iframes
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
        title={isIOS ? 'Install on iPhone / iPad' : 'Install on Android home screen'}
        className="px-3.5 py-2 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/75 text-emerald-300 text-xs font-semibold border border-emerald-500/40 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5" />
        <span>{isIOS ? 'Install on iOS' : 'Install on Android'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111A2B] border border-white/15 shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-300 shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="pwa-install-title"
                    className="font-display text-2xl font-extrabold text-white tracking-wide"
                  >
                    {isIOS ? 'Install on iPhone / iPad' : 'Install on Android'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Full-screen home screen app with offline support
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

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <strong className="text-white">Share</strong> button in the Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-white">Add</strong> to launch Football Imperialism like a native app.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  Open this app&apos;s URL directly in <strong className="text-white">Google Chrome</strong> on your Android phone (not inside a preview iframe).
                </li>
                <li>
                  Tap the <strong className="text-white">Install on Android</strong> button here—or tap Chrome&apos;s <strong className="text-white">⋮ menu</strong> in the top-right corner and select <strong className="text-white">Install app</strong> (or <strong className="text-white">Add to Home screen</strong>).
                </li>
                <li>
                  Tap <strong className="text-white">Install</strong>—Football Imperialism will appear in your Android app drawer &amp; home screen and run full-screen offline.
                </li>
              </ol>
            )}

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  void handleCopyLink();
                }}
                className="px-3.5 py-2.5 rounded-lg bg-[#1A263D] hover:bg-[#233250] text-amber-300 text-xs font-semibold border border-amber-400/30 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Link Copied' : 'Copy App Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowGuide(false);
                }}
                className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
