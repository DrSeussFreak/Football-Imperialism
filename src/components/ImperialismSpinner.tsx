import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Dices,
  FastForward,
  Flag,
  MapPin,
  Play,
  RotateCcw,
  UserPlus,
  X,
} from 'lucide-react';
import { NFL_TEAMS } from '../data/nflTeams';
import { POWER_EFFECT_MAP } from '../data/powerEffects';
import { NFLTeam, PowerEffectDef, RosterPlayer, USMapData } from '../types/game';
import { soundEngine } from '../utils/soundEngine';
import { BRAND_LOGO_SRC, BrandLogo } from './BrandLogo';
import { TeamCrest } from './TeamCrest';

export type SpinnerMode = 'TARGET' | 'FRANCHISE';

interface SpinnerSlice {
  id: string;
  label: string;
  sublabel: string;
  color: string;
  textColor: string;
  territoryId?: string;
  teamId?: string;
  isUnclaimed?: boolean;
  powerEffect?: PowerEffectDef;
}

interface ImperialismSpinnerProps {
  initialMode?: SpinnerMode;
  mapData: USMapData;
  ownership: Record<string, string | null>;
  playerTeamId: string;
  attackableIds: string[];
  eliminatedTeams: string[];
  teamsMap: Record<string, NFLTeam>;
  territoryPowers: Record<string, string>;
  topFreeAgent: RosterPlayer | null;
  onClose: () => void;
  onSelectTarget: (territoryId: string) => void;
  onClaimEmptyTerritory: (territoryId: string) => void;
  onOpenFreeAgency: () => void;
  onAutoSignTopFreeAgent: () => RosterPlayer | null;
  onPlayTarget: (territoryId: string) => void;
  onSimTarget: (territoryId: string) => void;
  onSwitchFranchise: (teamId: string) => void;
  onResetWheel: () => void;
  onLocateOnMap: (teamId: string) => void;
}

function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0F172A' : '#FFFFFF';
}

function buildSlicePath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(
    2
  )} ${y2.toFixed(2)} Z`;
}

export const ImperialismSpinner: React.FC<ImperialismSpinnerProps> = ({
  initialMode = 'TARGET',
  mapData,
  ownership,
  playerTeamId,
  attackableIds,
  eliminatedTeams,
  teamsMap,
  territoryPowers,
  topFreeAgent,
  onClose,
  onSelectTarget,
  onClaimEmptyTerritory,
  onOpenFreeAgency,
  onAutoSignTopFreeAgent,
  onPlayTarget,
  onSimTarget,
  onSwitchFranchise,
  onResetWheel,
  onLocateOnMap,
}) => {
  const [mode, setMode] = useState<SpinnerMode>(() => {
    if (initialMode === 'TARGET' && attackableIds.length === 0) return 'FRANCHISE';
    return initialMode;
  });

  const [rotation, setRotation] = useState<number>(0);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [winner, setWinner] = useState<SpinnerSlice | null>(null);
  const [lockedSlices, setLockedSlices] = useState<SpinnerSlice[] | null>(null);
  const [autoSignedFA, setAutoSignedFA] = useState<RosterPlayer | null>(null);

  const rafRef = useRef<number | null>(null);
  const rotationRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const eliminatedSet = useMemo(() => new Set(eliminatedTeams), [eliminatedTeams]);
  const playerTeam = teamsMap[playerTeamId];

  const liveSlices: SpinnerSlice[] = useMemo(() => {
    if (mode === 'TARGET') {
      return attackableIds.map((tid) => {
        const terr = mapData.territories[tid];
        const ownerId = ownership[tid];
        const owner = ownerId ? teamsMap[ownerId] : null;
        if (!owner) {
          const powerId = territoryPowers[tid];
          const powerDef = powerId ? POWER_EFFECT_MAP[powerId] : undefined;
          const prefix = powerDef ? (powerDef.kind === 'POWER_UP' ? '▲ ' : '▼ ') : '';
          return {
            id: tid,
            label: `${prefix}${terr.stateCode}`,
            sublabel: terr.name,
            color: '#FFFFFF',
            textColor: powerDef
              ? powerDef.kind === 'POWER_UP'
                ? '#047857'
                : '#BE123C'
              : '#0F172A',
            territoryId: tid,
            isUnclaimed: true,
            powerEffect: powerDef,
          };
        }
        return {
          id: tid,
          label: owner.abbr,
          sublabel: `${terr.name} (${owner.name})`,
          color: owner.primaryColor,
          textColor: getContrastText(owner.primaryColor),
          territoryId: tid,
          teamId: owner.id,
          isUnclaimed: false,
        };
      });
    }

    return NFL_TEAMS.filter((t) => !eliminatedSet.has(t.id)).map((t) => {
      const team = teamsMap[t.id] ?? t;
      return {
        id: team.id,
        label: team.abbr,
        sublabel: `${team.city} ${team.name}`,
        color: team.primaryColor,
        textColor: getContrastText(team.primaryColor),
        teamId: team.id,
      };
    });
  }, [mode, attackableIds, mapData, ownership, teamsMap, territoryPowers, eliminatedSet]);

  const eliminatedList = useMemo(
    () => NFL_TEAMS.filter((t) => eliminatedSet.has(t.id)).map((t) => teamsMap[t.id] ?? t),
    [eliminatedSet, teamsMap]
  );

  // Keep wheel visually locked on spun slices while showing result so claiming an empty state doesn't jitter the SVG
  const slices = lockedSlices ?? liveSlices;
  const count = slices.length;
  const sliceAngle = count > 0 ? 360 / count : 360;

  const handleModeSwitch = (nextMode: SpinnerMode) => {
    if (spinning || nextMode === mode) return;
    soundEngine.playClick();
    setMode(nextMode);
    setWinner(null);
    setLockedSlices(null);
    setAutoSignedFA(null);
  };

  const spinWheel = () => {
    if (spinning || liveSlices.length === 0) return;

    const slicesForSpin = [...liveSlices];
    setLockedSlices(slicesForSpin);
    setWinner(null);
    setAutoSignedFA(null);
    setSpinning(true);
    soundEngine.playClick();

    const n = slicesForSpin.length;
    const anglePerSlice = 360 / n;
    const winIdx = Math.floor(Math.random() * n);
    const chosen = slicesForSpin[winIdx];

    const midDeg = (winIdx + 0.5) * anglePerSlice;
    const jitter = (Math.random() - 0.5) * anglePerSlice * 0.55;
    const desiredMod = (((360 - (midDeg + jitter)) % 360) + 360) % 360;

    const startRot = rotationRef.current;
    const currentMod = ((startRot % 360) + 360) % 360;
    const deltaToTarget = (desiredMod - currentMod + 360) % 360;
    const extraSpins = (5 + Math.floor(Math.random() * 3)) * 360;
    const targetRot = startRot + extraSpins + deltaToTarget;

    const duration = 3400;
    const startTime = performance.now();
    let lastTickBucket = Math.floor(startRot / anglePerSlice);

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3.6);
      const currentRot = startRot + (targetRot - startRot) * eased;

      rotationRef.current = currentRot;
      setRotation(currentRot);

      const bucket = Math.floor(currentRot / anglePerSlice);
      if (bucket !== lastTickBucket) {
        lastTickBucket = bucket;
        soundEngine.playClick();
      }

      if (t < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        rafRef.current = null;
        setSpinning(false);
        setWinner(chosen);
        if (mode === 'TARGET' && chosen.isUnclaimed && chosen.territoryId) {
          onClaimEmptyTerritory(chosen.territoryId);
        } else {
          soundEngine.playFirstDown();
        }
      }
    };

    rafRef.current = requestAnimationFrame(animate);
  };

  const territoriesForTeam = (teamId: string) =>
    Object.values(ownership).filter((owner) => owner === teamId).length;

  const winnerTeam = winner?.teamId ? teamsMap[winner.teamId] : null;
  const winnerTerr = winner?.territoryId ? mapData.territories[winner.territoryId] : null;

  const cx = 210;
  const cy = 210;
  const r = 188;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-5xl rounded-2xl bg-[#0D1524] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 bg-[#111A2B] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size={38} />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                {mode === 'TARGET' ? 'Border Target Spinner' : '32-Team NFL Wheel'}
              </h2>
              <p className="text-xs text-slate-400">
                {mode === 'TARGET'
                  ? `${attackableIds.length} bordering targets for ${playerTeam?.city ?? ''} ${playerTeam?.name ?? ''} · Empty states grant land + Free Agent`
                  : `${NFL_TEAMS.length - eliminatedList.length} of ${NFL_TEAMS.length} franchises remaining · Losing teams enter Free Agency`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B111B] border border-white/10">
              <button
                type="button"
                disabled={spinning}
                onClick={() => handleModeSwitch('TARGET')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'TARGET'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Border Targets ({attackableIds.length})
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={() => handleModeSwitch('FRANCHISE')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'FRANCHISE'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                32-Team Wheel ({Math.max(0, NFL_TEAMS.length - eliminatedList.length)}/32)
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="Close spinner"
              className="w-8 h-8 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left 7 Cols: Interactive SVG Spinner */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center">
            <div className="relative w-full max-w-[430px] aspect-square flex items-center justify-center">
              {/* Top Pointer */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
                <svg width="34" height="36" viewBox="0 0 34 36" fill="none">
                  <path
                    d="M17 34L4 8C2.5 5 4.7 1.5 8 1.5H26C29.3 1.5 31.5 5 30 8L17 34Z"
                    fill="#F59E0B"
                    stroke="#0F172A"
                    strokeWidth="2.5"
                  />
                </svg>
              </div>

              {count === 0 ? (
                <div className="w-full max-w-[300px] aspect-square rounded-full bg-[#111A2B] border-2 border-dashed border-white/15 flex flex-col items-center justify-center text-center p-6">
                  <p className="text-sm font-semibold text-white mb-2">
                    {mode === 'TARGET'
                      ? 'No Bordering Targets Available'
                      : 'No Teams Remaining on the Wheel'}
                  </p>
                  <p className="text-xs text-slate-400 mb-4">
                    {mode === 'TARGET'
                      ? 'Switch to another franchise on the US map or open the 32-Team Wheel.'
                      : 'All 32 franchises have been eliminated from the wheel. Reset it to restore all 32 teams.'}
                  </p>
                  {mode === 'FRANCHISE' && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setLockedSlices(null);
                        setWinner(null);
                        onResetWheel();
                      }}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Wheel (All 32 Teams)</span>
                    </button>
                  )}
                </div>
              ) : (
                <svg
                  viewBox="0 0 420 420"
                  className="w-full h-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.55)]"
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r + 10}
                    fill="#0B111B"
                    stroke="#334155"
                    strokeWidth="3"
                  />

                  <g transform={`rotate(${rotation} ${cx} ${cy})`}>
                    {count === 1 ? (
                      <>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={slices[0].color}
                          stroke="#0B111B"
                          strokeWidth="2"
                        />
                        <text
                          x={cx}
                          y={cy - 85}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={slices[0].textColor}
                          fontSize="24"
                          fontWeight="800"
                          className="font-display select-none"
                        >
                          {slices[0].label}
                        </text>
                      </>
                    ) : (
                      slices.map((slice, idx) => {
                        const startDeg = idx * sliceAngle;
                        const endDeg = (idx + 1) * sliceAngle;
                        const midDeg = startDeg + sliceAngle / 2;
                        const textRad = ((midDeg - 90) * Math.PI) / 180;
                        const labelRadius = count > 20 ? r * 0.78 : count > 10 ? r * 0.72 : r * 0.64;
                        const tx = cx + labelRadius * Math.cos(textRad);
                        const ty = cy + labelRadius * Math.sin(textRad);
                        const isWinner = !spinning && winner?.id === slice.id;

                        return (
                          <g key={slice.id}>
                            <path
                              d={buildSlicePath(cx, cy, r, startDeg, endDeg)}
                              fill={slice.color}
                              stroke={isWinner ? '#FBBF24' : '#0B111B'}
                              strokeWidth={isWinner ? 3 : 1.25}
                            />
                            <text
                              x={tx}
                              y={ty}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fill={slice.textColor}
                              fontSize={count > 24 ? 10 : count > 12 ? 11.5 : 13.5}
                              fontWeight="800"
                              transform={`rotate(${midDeg - 90}, ${tx}, ${ty})`}
                              className="font-display select-none pointer-events-none"
                            >
                              {slice.label}
                            </text>
                          </g>
                        );
                      })
                    )}
                  </g>

                  {/* Center Spin Hub with Football Imperialism Emblem */}
                  <defs>
                    <clipPath id="spinner-hub-logo-clip">
                      <circle cx={cx} cy={cy} r="36" />
                    </clipPath>
                  </defs>
                  <g
                    onClick={spinWheel}
                    className={spinning ? 'cursor-wait' : 'cursor-pointer'}
                    role="button"
                    aria-label="Spin the wheel"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r="39"
                      fill="#0B111B"
                      stroke="#F59E0B"
                      strokeWidth="4"
                    />
                    <image
                      href={BRAND_LOGO_SRC}
                      x={cx - 36}
                      y={cy - 36}
                      width="72"
                      height="72"
                      preserveAspectRatio="xMidYMid slice"
                      clipPath="url(#spinner-hub-logo-clip)"
                      opacity="0.72"
                    />
                    <circle cx={cx} cy={cy} r="36" fill="rgba(11, 17, 27, 0.45)" />
                    <text
                      x={cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FDE047"
                      fontSize="13"
                      fontWeight="900"
                      letterSpacing="0.08em"
                      className="font-display select-none"
                      style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
                    >
                      {spinning ? '...' : 'SPIN'}
                    </text>
                  </g>
                </svg>
              )}
            </div>
          </div>

          {/* Right 5 Cols: Result & Controls */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="rounded-xl bg-[#111A2B] border border-white/10 p-5 space-y-4">
              {winner ? (
                mode === 'TARGET' ? (
                  winner.isUnclaimed && winnerTerr ? (
                    /* Landed on Unclaimed Empty State */
                    <>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                        Empty Territory Claimed!
                      </div>

                      <div>
                        <h3 className="font-display text-xl font-bold text-white leading-tight">
                          {winnerTerr.name} ({winnerTerr.stateCode})
                        </h3>
                        <p className="text-xs text-slate-300 mt-1">
                          Added to {playerTeam?.city} {playerTeam?.name} empire + unlocked 1 Free Agency signing!
                        </p>
                      </div>

                      {winner.powerEffect && (
                        <div
                          className={`rounded-lg border p-3 text-xs space-y-1 ${
                            winner.powerEffect.kind === 'POWER_UP'
                              ? 'bg-emerald-950/50 border-emerald-500/45 text-emerald-100'
                              : 'bg-rose-950/50 border-rose-500/45 text-rose-100'
                          }`}
                        >
                          <div
                            className={`font-bold flex items-center justify-between ${
                              winner.powerEffect.kind === 'POWER_UP'
                                ? 'text-emerald-300'
                                : 'text-rose-300'
                            }`}
                          >
                            <span>
                              {winner.powerEffect.kind === 'POWER_UP'
                                ? '▲ Power-Up Triggered!'
                                : '▼ Power-Down Triggered!'}
                            </span>
                            <span className="font-mono-num">{winner.powerEffect.summary}</span>
                          </div>
                          <div className="font-semibold text-white">{winner.powerEffect.name}</div>
                          <p className="text-[11px] opacity-85">
                            Applied to {playerTeam?.name} for the next {winner.powerEffect.durationGames} games.
                          </p>
                        </div>
                      )}

                      {autoSignedFA && (
                        <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/35 p-2.5 text-xs text-emerald-200">
                          Signed <span className="font-bold text-white">{autoSignedFA.name}</span> ({autoSignedFA.ovr} OVR {autoSignedFA.position}) to {playerTeam?.abbr}!
                        </div>
                      )}

                      <div className="space-y-2 pt-1">
                        {!autoSignedFA && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                onOpenFreeAgency();
                                onClose();
                              }}
                              className="w-full py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <UserPlus className="w-4 h-4" />
                              <span>Pick Free Agency Player</span>
                            </button>

                            {topFreeAgent && (
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playAnnex();
                                  const signed = onAutoSignTopFreeAgent();
                                  if (signed) setAutoSignedFA(signed);
                                }}
                                className="w-full py-2.5 px-3 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] text-amber-300 font-semibold text-xs border border-amber-400/30 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Flag className="w-3.5 h-3.5" />
                                <span>
                                  Auto-Sign Top FA: {topFreeAgent.name} ({topFreeAgent.ovr} {topFreeAgent.position})
                                </span>
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={spinWheel}
                          disabled={spinning || liveSlices.length === 0}
                          className="w-full py-2.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Dices className="w-3.5 h-3.5" />
                          <span>Spin Again</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    /* Landed on Rival Bordering Territory */
                    <>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                        Selected Invasion Target
                      </div>

                      {winnerTeam && winnerTerr && (
                        <>
                          <div className="flex items-center gap-3.5">
                            <TeamCrest team={winnerTeam} size={52} />
                            <div className="min-w-0">
                              <h3 className="font-display text-xl font-bold text-white leading-tight truncate">
                                {winnerTerr.name}
                              </h3>
                              <div className="text-xs text-slate-400 mt-0.5">
                                Defended by {winnerTeam.city} {winnerTeam.name} ({winnerTeam.ovr} OVR)
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-2 text-center">
                            {[
                              { label: 'OVR', value: winnerTeam.ovr },
                              { label: 'OFF', value: winnerTeam.offense },
                              { label: 'DEF', value: winnerTeam.defense },
                              { label: 'SPD', value: winnerTeam.speed },
                            ].map((stat) => (
                              <div
                                key={stat.label}
                                className="rounded-lg bg-[#0B111B] border border-white/10 py-2"
                              >
                                <div className="text-[10px] text-slate-400 font-semibold">
                                  {stat.label}
                                </div>
                                <div className="font-mono-num text-sm font-bold text-white mt-0.5">
                                  {stat.value}
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="space-y-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                onPlayTarget(winnerTerr.id);
                                onClose();
                              }}
                              className="w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              <span>Play Match vs {winnerTeam.name}</span>
                            </button>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onSimTarget(winnerTerr.id);
                                  onClose();
                                }}
                                className="py-2.5 px-3 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] text-slate-200 font-semibold text-xs border border-white/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <FastForward className="w-3.5 h-3.5" />
                                <span>Quick Sim</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playClick();
                                  onSelectTarget(winnerTerr.id);
                                  onClose();
                                }}
                                className="py-2.5 px-3 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] text-slate-200 font-semibold text-xs border border-white/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                <span>Inspect State</span>
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  )
                ) : (
                  /* 32-Team Wheel Winner */
                  winnerTeam && (
                    <>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                        {NFL_TEAMS.length - eliminatedList.length === 1
                          ? 'Last Team Standing on the Wheel'
                          : 'Wheel Selected Franchise'}
                      </div>

                      <div className="flex items-center gap-3.5">
                        <TeamCrest team={winnerTeam} size={52} />
                        <div className="min-w-0">
                          <h3 className="font-display text-xl font-bold text-white leading-tight truncate">
                            {winnerTeam.city} {winnerTeam.name}
                          </h3>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {winnerTeam.division} · {territoriesForTeam(winnerTeam.id)} Territory
                            {territoriesForTeam(winnerTeam.id) === 1 ? '' : 's'} Owned
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center">
                        {[
                          { label: 'OVR', value: winnerTeam.ovr },
                          { label: 'OFF', value: winnerTeam.offense },
                          { label: 'DEF', value: winnerTeam.defense },
                          { label: 'SPD', value: winnerTeam.speed },
                        ].map((stat) => (
                          <div
                            key={stat.label}
                            className="rounded-lg bg-[#0B111B] border border-white/10 py-2"
                          >
                            <div className="text-[10px] text-slate-400 font-semibold">
                              {stat.label}
                            </div>
                            <div className="font-mono-num text-sm font-bold text-white mt-0.5">
                              {stat.value}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onSwitchFranchise(winnerTeam.id);
                            onClose();
                          }}
                          className="w-full py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Crosshair className="w-4 h-4" />
                          <span>
                            Control {winnerTeam.city} {winnerTeam.name}
                          </span>
                        </button>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onLocateOnMap(winnerTeam.id);
                              onClose();
                            }}
                            className="py-2.5 px-3 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] text-slate-200 font-semibold text-xs border border-white/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Locate on Map</span>
                          </button>

                          <button
                            type="button"
                            onClick={spinWheel}
                            disabled={spinning}
                            className="py-2.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Dices className="w-3.5 h-3.5" />
                            <span>Spin Again</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )
                )
              ) : (
                <div className="text-center py-4 space-y-3">
                  <div className="text-sm font-semibold text-white">
                    {spinning
                      ? 'Spinning...'
                      : mode === 'TARGET'
                        ? 'Spin for Next Border Target'
                        : 'Ready to Spin 32-Team Wheel'}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {mode === 'TARGET'
                      ? 'Land on a white unclaimed state to grab free land + a Free Agent (and trigger any ▲ Power-Up or ▼ Power-Down on it), or land on a rival team to battle.'
                      : 'Spin to randomly pick any active NFL franchise to take control of on the US map.'}
                  </p>
                  <button
                    type="button"
                    onClick={spinWheel}
                    disabled={spinning || liveSlices.length === 0}
                    className="w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Dices className="w-4 h-4" />
                    <span>
                      {spinning
                        ? 'Spinning...'
                        : mode === 'TARGET'
                          ? 'Spin Target'
                          : 'Spin Team Wheel'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {mode === 'FRANCHISE' && (
              <div className="rounded-xl bg-[#111A2B] border border-white/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">
                    Removed from Wheel ({eliminatedList.length})
                  </span>
                  {eliminatedList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setLockedSlices(null);
                        setWinner(null);
                        onResetWheel();
                      }}
                      className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Wheel</span>
                    </button>
                  )}
                </div>

                {eliminatedList.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    All 32 teams are currently active on the wheel. Losing teams are removed and their roster enters Free Agency.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                    {eliminatedList.map((team) => (
                      <span
                        key={team.id}
                        className="px-2 py-0.5 rounded bg-[#0B111B] border border-white/10 text-[10px] font-mono-num font-bold text-slate-400 line-through"
                      >
                        {team.abbr}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
