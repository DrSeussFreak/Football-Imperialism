import React, { useRef, useState } from 'react';

type TouchFieldPhase =
  | 'PRE_SNAP'
  | 'LIVE'
  | 'PLAY_OVER'
  | 'PAT_CHOICE'
  | 'KICK_METER'
  | 'GAME_OVER';

interface AndroidTouchControlsProps {
  phase: TouchFieldPhase;
  possession: 'PLAYER' | 'OPPONENT';
  isIntReturn: boolean;
  isQbWithBall: boolean;
  specialTeamsLabel: string | null;
  staminaPct: number;
  onAxisChange: (x: number, y: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onSnap: () => void;
  onKick: () => void;
  onThrow: (key: '1' | '2' | '3' | '4') => void;
  onSpecialMove: (
    move:
      | 'JUKE'
      | 'SPIN'
      | 'STIFF_ARM'
      | 'SLIDE'
      | 'OFF_DIVE'
      | 'PUMP_FAKE'
      | 'DIVE'
      | 'HIT_STICK'
      | 'SWAT'
      | 'SWITCH_DEF'
  ) => void;
}

function haptic(pattern: number | number[]) {
  const nativeBridge =
    typeof window !== 'undefined'
      ? (window as unknown as { AndroidNative?: { vibrate?: (ms: number) => void } }).AndroidNative
      : undefined;
  if (nativeBridge && typeof nativeBridge.vibrate === 'function') {
    try {
      const ms = Array.isArray(pattern) ? pattern[0] ?? 18 : pattern;
      nativeBridge.vibrate(ms);
      return;
    } catch {
      // Fallback to web vibrate
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore if vibration is blocked
    }
  }
}

export const AndroidTouchControls: React.FC<AndroidTouchControlsProps> = ({
  phase,
  possession,
  isIntReturn,
  isQbWithBall,
  specialTeamsLabel,
  staminaPct,
  onAxisChange,
  onSprintChange,
  onSnap,
  onKick,
  onThrow,
  onSpecialMove,
}) => {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintHeld, setSprintHeld] = useState(false);

  if (phase === 'GAME_OVER') return null;

  const userIsBallCarrier =
    (possession === 'PLAYER' && !isIntReturn) || (possession === 'OPPONENT' && isIntReturn);

  const MAX_RADIUS = 40;

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
    }
    setKnobPos({ x: dx, y: dy });
    // Deadzone 10% for crisp stationary control
    const normX = Math.abs(dx / MAX_RADIUS) < 0.1 ? 0 : dx / MAX_RADIUS;
    const normY = Math.abs(dy / MAX_RADIUS) < 0.1 ? 0 : dy / MAX_RADIUS;
    onAxisChange(normX, normY);
  };

  const resetStick = () => {
    activePointerIdRef.current = null;
    setKnobPos({ x: 0, y: 0 });
    onAxisChange(0, 0);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    resetStick();
  };

  const handleSprintDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSprintHeld(true);
    onSprintChange(true);
    haptic(12);
  };

  const handleSprintUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setSprintHeld(false);
    onSprintChange(false);
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 flex items-end justify-between p-3 sm:p-4 select-none touch-none"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Left Thumb: 360° Virtual Analog Stick (Active during Live Play) */}
      <div className="pointer-events-auto">
        {phase === 'LIVE' ? (
          <div
            ref={stickBaseRef}
            onPointerDown={handleStickDown}
            onPointerMove={handleStickMove}
            onPointerUp={handleStickUp}
            onPointerCancel={handleStickUp}
            aria-label="Virtual movement thumbstick"
            className="relative w-28 h-28 rounded-full bg-[#070C16]/65 border-2 border-white/25 backdrop-blur-sm flex items-center justify-center touch-none shadow-2xl"
          >
            {/* Cardinal directional markers */}
            <span className="absolute top-2 text-[9px] font-bold text-white/35">▲</span>
            <span className="absolute bottom-2 text-[9px] font-bold text-white/35">▼</span>
            <span className="absolute left-2.5 text-[9px] font-bold text-white/35">◀</span>
            <span className="absolute right-2.5 text-[9px] font-bold text-white/35">▶</span>

            {/* Floating Analog Knob */}
            <div
              className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 border-2 border-white/80 shadow-lg transition-transform duration-75"
              style={{
                transform: `translate3d(${knobPos.x}px, ${knobPos.y}px, 0)`,
              }}
            />
          </div>
        ) : (
          <div className="w-20 h-1" />
        )}
      </div>

      {/* Right Thumb: Context-Aware Madden Mobile Action Cluster */}
      <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none">
        {phase === 'PRE_SNAP' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              haptic(22);
              onSnap();
            }}
            className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 active:scale-95 text-slate-950 font-display text-lg font-extrabold tracking-wide border-2 border-white/75 shadow-2xl flex flex-col items-center justify-center leading-tight cursor-pointer"
          >
            <span>{specialTeamsLabel ?? 'SNAP'}</span>
            <span className="text-[9px] font-sans font-bold uppercase opacity-80">Tap</span>
          </button>
        )}

        {phase === 'KICK_METER' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              haptic(25);
              onKick();
            }}
            className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 active:scale-95 text-slate-950 font-display text-lg font-extrabold tracking-wide border-2 border-white/75 shadow-2xl flex flex-col items-center justify-center leading-tight cursor-pointer"
          >
            <span>KICK</span>
            <span className="text-[9px] font-sans font-bold uppercase opacity-80">Tap Now</span>
          </button>
        )}

        {phase === 'LIVE' && userIsBallCarrier && isQbWithBall && (
          <>
            {/* Receiver Throw Buttons [1] [2] [3] [4] */}
            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: '1', label: 'WR1', color: 'from-sky-400 to-sky-600' },
                  { key: '2', label: 'WR2', color: 'from-emerald-400 to-emerald-600' },
                  { key: '3', label: 'TE', color: 'from-amber-400 to-amber-600' },
                  { key: '4', label: 'RB', color: 'from-violet-400 to-violet-600' },
                ] as const
              ).map((rec) => (
                <button
                  key={rec.key}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    haptic(16);
                    onThrow(rec.key);
                  }}
                  className={`w-12 h-12 rounded-full bg-gradient-to-br ${rec.color} active:scale-90 text-slate-950 font-extrabold border-2 border-white/80 shadow-xl flex flex-col items-center justify-center leading-none cursor-pointer`}
                >
                  <span className="font-mono-num text-sm">{rec.key}</span>
                  <span className="text-[8px] font-bold uppercase mt-0.5">{rec.label}</span>
                </button>
              ))}
            </div>

            {/* Pocket Utility Row: Pump, Slide, Turbo Scramble */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(12);
                  onSpecialMove('PUMP_FAKE');
                }}
                className="px-3 h-11 rounded-full bg-[#0B1424]/85 active:scale-95 text-slate-100 text-[11px] font-bold border border-white/25 backdrop-blur-sm shadow-lg cursor-pointer"
              >
                PUMP
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(20);
                  onSpecialMove('SLIDE');
                }}
                className="px-3 h-11 rounded-full bg-sky-600/85 active:scale-95 text-white text-[11px] font-bold border border-sky-300/60 shadow-lg cursor-pointer"
              >
                SLIDE
              </button>
              <button
                type="button"
                onPointerDown={handleSprintDown}
                onPointerUp={handleSprintUp}
                onPointerCancel={handleSprintUp}
                className={`w-16 h-16 rounded-full font-display text-sm font-extrabold border-2 shadow-xl flex flex-col items-center justify-center leading-none cursor-pointer transition-transform ${
                  sprintHeld
                    ? 'bg-amber-400 text-slate-950 border-white scale-95'
                    : 'bg-amber-500/85 text-slate-950 border-amber-200/80'
                }`}
              >
                <span>TURBO</span>
                <span className="text-[9px] font-mono-num font-bold mt-0.5">{staminaPct}%</span>
              </button>
            </div>
          </>
        )}

        {phase === 'LIVE' && userIsBallCarrier && !isQbWithBall && (
          <>
            {/* Skill Moves Row: Juke, Spin, Stiff Arm */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(16);
                  onSpecialMove('JUKE');
                }}
                className="w-12 h-12 rounded-full bg-amber-500/85 active:scale-90 text-slate-950 text-[10px] font-extrabold border-2 border-amber-200/80 shadow-lg cursor-pointer"
              >
                JUKE
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(16);
                  onSpecialMove('SPIN');
                }}
                className="w-12 h-12 rounded-full bg-purple-500/85 active:scale-90 text-white text-[10px] font-extrabold border-2 border-purple-200/80 shadow-lg cursor-pointer"
              >
                SPIN
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(18);
                  onSpecialMove('STIFF_ARM');
                }}
                className="w-12 h-12 rounded-full bg-orange-500/85 active:scale-90 text-slate-950 text-[10px] font-extrabold border-2 border-orange-200/80 shadow-lg cursor-pointer"
              >
                STIFF
              </button>
            </div>

            {/* Ground Contact & Sprint Row: Slide, Dive, Turbo */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(22);
                  onSpecialMove('SLIDE');
                }}
                className="px-3 h-11 rounded-full bg-sky-600/90 active:scale-95 text-white text-[11px] font-bold border border-sky-300/70 shadow-lg cursor-pointer"
              >
                SLIDE
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(25);
                  onSpecialMove('OFF_DIVE');
                }}
                className="px-3 h-11 rounded-full bg-emerald-600/90 active:scale-95 text-white text-[11px] font-bold border border-emerald-300/70 shadow-lg cursor-pointer"
              >
                DIVE
              </button>
              <button
                type="button"
                onPointerDown={handleSprintDown}
                onPointerUp={handleSprintUp}
                onPointerCancel={handleSprintUp}
                className={`w-16 h-16 rounded-full font-display text-sm font-extrabold border-2 shadow-xl flex flex-col items-center justify-center leading-none cursor-pointer transition-transform ${
                  sprintHeld
                    ? 'bg-amber-400 text-slate-950 border-white scale-95'
                    : 'bg-amber-500/85 text-slate-950 border-amber-200/80'
                }`}
              >
                <span>TURBO</span>
                <span className="text-[9px] font-mono-num font-bold mt-0.5">{staminaPct}%</span>
              </button>
            </div>
          </>
        )}

        {phase === 'LIVE' && !userIsBallCarrier && (
          <>
            {/* Defense Top Row: Switch, Swat/Pick */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(14);
                  onSpecialMove('SWITCH_DEF');
                }}
                className="px-3.5 h-11 rounded-full bg-sky-600/90 active:scale-95 text-white text-[11px] font-extrabold border border-sky-300/70 shadow-lg cursor-pointer"
              >
                SWITCH
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(18);
                  onSpecialMove('SWAT');
                }}
                className="px-3.5 h-11 rounded-full bg-emerald-600/90 active:scale-95 text-white text-[11px] font-extrabold border border-emerald-300/70 shadow-lg cursor-pointer"
              >
                PICK / SWAT
              </button>
            </div>

            {/* Defense Primary Row: Hit Stick + Dive Tackle */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(28);
                  onSpecialMove('HIT_STICK');
                }}
                className="w-14 h-14 rounded-full bg-rose-600/90 active:scale-90 text-white text-[10px] font-extrabold border-2 border-rose-200/80 shadow-xl leading-tight cursor-pointer"
              >
                HIT
                <br />
                STICK
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  haptic(28);
                  onSpecialMove('DIVE');
                }}
                className="w-16 h-16 rounded-full bg-amber-500/90 active:scale-90 text-slate-950 font-display text-sm font-extrabold border-2 border-white/80 shadow-xl leading-tight cursor-pointer"
              >
                DIVE
                <br />
                TACKLE
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
