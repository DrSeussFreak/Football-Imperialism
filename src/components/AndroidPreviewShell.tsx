import React, { useEffect, useState } from 'react';
import { Smartphone, Tablet } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface AndroidPreviewShellProps {
  children: React.ReactNode;
}

type DevicePreset = 'PHONE' | 'FOLD_OPEN';

const PRESETS: Record<DevicePreset, { label: string; width: number; height: number }> = {
  PHONE: { label: 'Pixel Phone', width: 390, height: 844 },
  FOLD_OPEN: { label: 'Pixel Fold Open', width: 680, height: 844 },
};

function shouldRenderDirectNative(): boolean {
  if (typeof window === 'undefined') return true;
  const ua = navigator.userAgent || '';
  const isNativeApk =
    ua.includes('FootballImperialismAndroid') ||
    window.location.hostname === 'appassets.androidplatform.net' ||
    Boolean((window as unknown as { AndroidNative?: unknown }).AndroidNative);
  const isEmbeddedPreview = new URLSearchParams(window.location.search).get('androidPreview') === '1';
  const isMobileDevice = /android|iphone|ipad|ipod/i.test(ua) || window.innerWidth < 768;
  return isNativeApk || isEmbeddedPreview || isMobileDevice;
}

export const AndroidPreviewShell: React.FC<AndroidPreviewShellProps> = ({ children }) => {
  const [directMode, setDirectMode] = useState<boolean>(shouldRenderDirectNative);
  const [preset, setPreset] = useState<DevicePreset>('PHONE');

  useEffect(() => {
    const onResize = () => setDirectMode(shouldRenderDirectNative());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // On real Android devices, inside the APK, or inside the preview iframe: render 100% full-screen directly
  if (directMode) {
    return <>{children}</>;
  }

  const active = PRESETS[preset];
  const iframeUrl = `${window.location.pathname}?androidPreview=1`;

  return (
    <div className="min-h-screen w-full bg-[#060A12] text-slate-100 flex flex-col items-center justify-center p-4 gap-3 select-none">
      {/* Compact Android Preview Switcher */}
      <div className="flex items-center justify-between gap-4 w-full max-w-[740px] px-3 py-2 rounded-xl bg-[#0E1624] border border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size={28} rounded="md" />
          <div className="min-w-0">
            <div className="font-display text-base font-extrabold tracking-wide text-white leading-none">
              FOOTBALL IMPERIALISM · ANDROID PREVIEW
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              Native Android viewport ({active.width} × {active.height})
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080D16] border border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setPreset('PHONE')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              preset === 'PHONE'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Phone</span>
          </button>
          <button
            type="button"
            onClick={() => setPreset('FOLD_OPEN')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              preset === 'FOLD_OPEN'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Tablet className="w-3.5 h-3.5" />
            <span>Fold Open</span>
          </button>
        </div>
      </div>

      {/* Pixel Android Hardware Frame */}
      <div
        className="relative rounded-[38px] bg-[#161C26] p-[10px] border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.85)] transition-all duration-200 max-w-full"
        style={{
          width: active.width + 20,
          height: 'min(calc(100vh - 96px), 864px)',
        }}
      >
        {/* Top Android Status Bar & Camera Punch-Hole */}
        <div className="w-full h-full rounded-[28px] overflow-hidden bg-[#0B111B] flex flex-col border border-black">
          <div className="h-7 px-5 bg-[#0B111B] flex items-center justify-between text-[11px] font-mono-num text-slate-300 shrink-0 border-b border-white/5 relative">
            <span>9:41</span>
            <span
              className="w-3 h-3 rounded-full bg-[#04070D] border border-white/10 absolute left-1/2 -translate-x-1/2"
              aria-hidden="true"
            />
            <span className="text-[10px] text-slate-400">5G · 100%</span>
          </div>

          <iframe
            key={preset}
            src={iframeUrl}
            title="Football Imperialism Android App Preview"
            className="w-full flex-1 border-0 bg-[#0B111B]"
          />

          {/* Android Gesture Pill Bar */}
          <div className="h-4 bg-[#0E1624] flex items-center justify-center shrink-0">
            <span className="w-28 h-1 rounded-full bg-white/30" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
};
