import React, { useMemo, useState } from 'react';
import { NFL_TEAM_MAP } from '../data/nflTeams';
import { POWER_EFFECT_MAP } from '../data/powerEffects';
import { CampaignPhase, NFLTeam, USMapData } from '../types/game';
import { getAttackOriginTerritory } from '../utils/usMapBuilder';
import { BrandLogo } from './BrandLogo';

export type MapDisplayMode = 'EMPIRES' | 'ORIGINAL' | 'STRENGTH';

interface ImperialismMapProps {
  mapData: USMapData;
  ownership: Record<string, string | null>;
  playerTeamId: string;
  attackableIds: string[];
  selectedTerritoryId: string | null;
  phase: CampaignPhase;
  displayMode: MapDisplayMode;
  recentlyAnnexedId: string | null;
  teamsMap?: Record<string, NFLTeam>;
  territoryPowers?: Record<string, string>;
  onSelectTerritory: (territoryId: string) => void;
}

function strengthToColor(ovr: number): string {
  if (ovr >= 86) return '#B91C1C';
  if (ovr >= 82) return '#D97706';
  if (ovr >= 78) return '#0369A1';
  return '#334155';
}

export const ImperialismMap: React.FC<ImperialismMapProps> = ({
  mapData,
  ownership,
  playerTeamId,
  attackableIds,
  selectedTerritoryId,
  phase,
  displayMode,
  recentlyAnnexedId,
  teamsMap = NFL_TEAM_MAP,
  territoryPowers = {},
  onSelectTerritory,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const attackableSet = useMemo(() => new Set(attackableIds), [attackableIds]);

  const attackOrigin = useMemo(() => {
    if (!selectedTerritoryId || !attackableSet.has(selectedTerritoryId)) return null;
    return getAttackOriginTerritory(playerTeamId, selectedTerritoryId, ownership, mapData);
  }, [attackableSet, mapData, ownership, playerTeamId, selectedTerritoryId]);

  const selectedTerritory = selectedTerritoryId ? mapData.territories[selectedTerritoryId] : null;
  const hoveredTerritory = hoveredId ? mapData.territories[hoveredId] : null;
  const hoveredOwnerId = hoveredTerritory ? ownership[hoveredTerritory.id] : null;
  const hoveredOwnerTeam = hoveredOwnerId ? teamsMap[hoveredOwnerId] : null;
  const hoveredPowerId =
    hoveredTerritory && !hoveredOwnerTeam ? territoryPowers[hoveredTerritory.id] : undefined;
  const hoveredPower = hoveredPowerId ? POWER_EFFECT_MAP[hoveredPowerId] : null;

  const isAnnexMode = phase === 'ANNEX_BONUS';

  const attackArrowPath = useMemo(() => {
    if (!attackOrigin || !selectedTerritory) return null;
    const x1 = attackOrigin.labelX;
    const y1 = attackOrigin.labelY;
    const x2 = selectedTerritory.labelX;
    const y2 = selectedTerritory.labelY;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2 - Math.min(44, Math.hypot(x2 - x1, y2 - y1) * 0.22);
    return `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;
  }, [attackOrigin, selectedTerritory]);

  return (
    <div className="relative w-full bg-[#090F19] rounded-xl border border-white/10 overflow-hidden select-none">
      <svg
        viewBox="0 0 975 610"
        className="w-full h-auto block"
        role="img"
        aria-label="Interactive United States Football Imperialism state territory map"
      >
        <defs>
          <pattern id="war-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path
              d="M 32 0 L 0 0 0 32"
              fill="none"
              stroke="rgba(148, 163, 184, 0.05)"
              strokeWidth="1"
            />
          </pattern>
          <marker
            id="attack-arrowhead"
            markerWidth="9"
            markerHeight="9"
            refX="7"
            refY="4.5"
            orient="auto"
          >
            <path d="M 0 1 L 8 4.5 L 0 8 z" fill={isAnnexMode ? '#10B981' : '#EAB308'} />
          </marker>
          <filter id="glow-gold" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#EAB308" floodOpacity="0.6" />
          </filter>
        </defs>

        <rect width="975" height="610" fill="#090F19" />
        <rect width="975" height="610" fill="url(#war-grid)" />

        {/* Layer 1: 58 State-Aligned Territories (32 NFL Home Regions + 26 White Unclaimed States) */}
        <g>
          {mapData.territoryList.map((territory) => {
            const ownerId =
              displayMode === 'ORIGINAL' ? territory.homeTeamId : ownership[territory.id];
            const ownerTeam = ownerId ? teamsMap[ownerId] : null;
            const isUnclaimed = !ownerTeam;
            const isOwnedByPlayer = ownerId === playerTeamId;
            const isAttackable = attackableSet.has(territory.id);
            const isSelected = selectedTerritoryId === territory.id;
            const isRecentlyAnnexed = recentlyAnnexedId === territory.id;

            let fill = '#FFFFFF'; // Crisp pure white for unclaimed US states
            if (ownerTeam) {
              fill =
                displayMode === 'STRENGTH'
                  ? strengthToColor(ownerTeam.ovr)
                  : ownerTeam.primaryColor;
            }

            const opacity =
              isAnnexMode && !isAttackable && !isOwnedByPlayer
                ? 0.42
                : isSelected
                  ? 1
                  : isUnclaimed
                    ? 1
                    : isOwnedByPlayer
                      ? 0.98
                      : isAttackable
                        ? 0.94
                        : 0.88;

            return (
              <path
                key={territory.id}
                d={territory.pathD}
                fill={fill}
                fillOpacity={opacity}
                stroke={
                  isSelected
                    ? '#EAB308'
                    : isRecentlyAnnexed
                      ? '#10B981'
                      : isOwnedByPlayer
                        ? '#FDE047'
                        : isUnclaimed
                          ? '#94A3B8'
                          : '#0F172A'
                }
                strokeWidth={isSelected ? 2.8 : isOwnedByPlayer ? 1.5 : 1.0}
                className="territory-path cursor-pointer"
                onMouseEnter={() => setHoveredId(territory.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === territory.id ? null : prev))}
                onClick={() => onSelectTerritory(territory.id)}
              />
            );
          })}
        </g>

        {/* Layer 2: Crisp US State Borders */}
        <path
          d={mapData.stateBordersD}
          fill="none"
          stroke="rgba(15, 23, 42, 0.52)"
          strokeWidth="0.95"
          className="pointer-events-none"
        />

        {/* Layer 3: Outer US National Border */}
        <path
          d={mapData.nationBorderD}
          fill="none"
          stroke="rgba(226, 232, 240, 0.55)"
          strokeWidth="1.25"
          className="pointer-events-none"
        />

        {/* Layer 4: Pulsing Highlight Borders on Attackable Adjacent Territories */}
        <g className="pointer-events-none">
          {mapData.territoryList
            .filter((t) => attackableSet.has(t.id))
            .map((t) => {
              const isSelected = selectedTerritoryId === t.id;
              return (
                <path
                  key={`target-${t.id}`}
                  d={t.pathD}
                  fill="none"
                  stroke={isAnnexMode ? '#10B981' : isSelected ? '#EAB308' : '#F59E0B'}
                  strokeWidth={isSelected ? 3.2 : isAnnexMode ? 2.5 : 2.0}
                  strokeDasharray={isSelected ? undefined : '5 3'}
                  className={isSelected ? '' : 'annex-target-stroke'}
                />
              );
            })}
        </g>

        {/* Layer 5: Curved Invasion Vector Arrow */}
        {attackArrowPath && (
          <g className="pointer-events-none" filter="url(#glow-gold)">
            <path
              d={attackArrowPath}
              fill="none"
              stroke={isAnnexMode ? '#10B981' : '#EAB308'}
              strokeWidth="3.2"
              strokeDasharray="7 4"
              markerEnd="url(#attack-arrowhead)"
            />
          </g>
        )}

        {/* Layer 6: Team Crests on Claimed States & Clean State Codes on White Unclaimed States */}
        <g className="pointer-events-none">
          {mapData.territoryList.map((territory) => {
            const ownerId =
              displayMode === 'ORIGINAL' ? territory.homeTeamId : ownership[territory.id];
            const displayTeam = ownerId ? teamsMap[ownerId] : null;
            const isOwnedByPlayer = ownerId === playerTeamId;
            const isAttackable = attackableSet.has(territory.id);
            const isSelected = selectedTerritoryId === territory.id;
            const isCapital = ownerId !== null && ownerId === territory.homeTeamId;

            if (!displayTeam) {
              const powerId = displayMode === 'EMPIRES' ? territoryPowers[territory.id] : undefined;
              const powerDef = powerId ? POWER_EFFECT_MAP[powerId] : null;
              const isPowerUp = powerDef?.kind === 'POWER_UP';

              // Unclaimed white state label + optional Power-Up / Power-Down emblem
              return (
                <g
                  key={`label-${territory.id}`}
                  transform={`translate(${territory.labelX}, ${territory.labelY})`}
                >
                  {(isSelected || (isAnnexMode && isAttackable)) && (
                    <circle
                      r={powerDef ? 14 : 12}
                      fill="none"
                      stroke={isAnnexMode ? '#10B981' : '#D97706'}
                      strokeWidth="2"
                    />
                  )}
                  {powerDef ? (
                    <>
                      <circle
                        r={10.5}
                        fill={isPowerUp ? '#059669' : '#BE123C'}
                        stroke={isPowerUp ? '#FACC15' : '#0F172A'}
                        strokeWidth="1.8"
                      />
                      <text
                        y="3.4"
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontFamily="Barlow Condensed, system-ui, sans-serif"
                        fontWeight="800"
                        fontSize="11"
                      >
                        {isPowerUp ? '▲' : '▼'}
                      </text>
                      <text
                        y="19"
                        textAnchor="middle"
                        fill="#0F172A"
                        fontFamily="Barlow Condensed, system-ui, sans-serif"
                        fontWeight="800"
                        fontSize="9"
                        letterSpacing="0.04em"
                      >
                        {territory.stateCode}
                      </text>
                    </>
                  ) : (
                    <text
                      y="3.5"
                      textAnchor="middle"
                      fill="#1E293B"
                      fontFamily="Barlow Condensed, system-ui, sans-serif"
                      fontWeight="700"
                      fontSize="10.5"
                      letterSpacing="0.05em"
                    >
                      {territory.stateCode}
                    </text>
                  )}
                </g>
              );
            }

            const badgeR = isSelected ? 12.5 : isOwnedByPlayer ? 11 : 10;

            return (
              <g
                key={`label-${territory.id}`}
                transform={`translate(${territory.labelX}, ${territory.labelY})`}
              >
                {(isSelected || (isAnnexMode && isAttackable)) && (
                  <circle
                    r={badgeR + 4}
                    fill="none"
                    stroke={isAnnexMode ? '#10B981' : '#EAB308'}
                    strokeWidth="2"
                  />
                )}

                <circle
                  r={badgeR}
                  fill={displayTeam.primaryColor}
                  stroke={isOwnedByPlayer ? '#FACC15' : displayTeam.secondaryColor}
                  strokeWidth={isOwnedByPlayer ? 2.1 : 1.5}
                />

                <text
                  y="3.2"
                  textAnchor="middle"
                  fill={displayTeam.textColor}
                  fontFamily="Barlow Condensed, system-ui, sans-serif"
                  fontWeight="800"
                  fontSize={displayTeam.abbr.length > 2 ? '8' : '9'}
                  letterSpacing="0.03em"
                >
                  {displayTeam.abbr}
                </text>

                {isCapital && displayMode === 'EMPIRES' && (
                  <circle
                    cx={badgeR - 2}
                    cy={-badgeR + 2}
                    r="2.3"
                    fill="#FACC15"
                    stroke="#090F19"
                    strokeWidth="0.85"
                  />
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Bonus Annexation Guidance Banner */}
      {isAnnexMode && (
        <div className="absolute top-3 left-3 right-3 sm:right-auto bg-emerald-950/95 border border-emerald-400/50 rounded-lg px-4 py-2.5 shadow-xl">
          <div className="font-display text-lg font-bold text-emerald-300 tracking-wide leading-tight">
            BONUS ANNEXATION ACTIVE
          </div>
          <div className="text-xs text-emerald-100/90 mt-0.5">
            Click any highlighted adjacent state on the map to immediately absorb it into your empire.
          </div>
        </div>
      )}

      {/* Floating Hover Tooltip */}
      {hoveredTerritory && (
        <div className="pointer-events-none absolute bottom-3 left-3 bg-[#0B111B]/95 border border-white/15 rounded-lg px-3.5 py-2.5 shadow-xl max-w-xs">
          <div className="flex items-center justify-between gap-4">
            <span className="font-display text-base font-bold text-white tracking-wide">
              {hoveredTerritory.name}
            </span>
            {hoveredOwnerTeam ? (
              <span className="font-mono-num text-xs text-amber-400 font-semibold">
                OVR {hoveredOwnerTeam.ovr}
              </span>
            ) : (
              <span className="text-xs text-slate-300 font-semibold">Unclaimed</span>
            )}
          </div>
          <div className="text-xs text-slate-300 mt-0.5">
            {hoveredOwnerTeam ? (
              <>
                Ruled by{' '}
                <span className="font-semibold text-white">
                  {hoveredOwnerTeam.city} {hoveredOwnerTeam.name}
                </span>
              </>
            ) : hoveredPower ? (
              <span
                className={`font-semibold ${
                  hoveredPower.kind === 'POWER_UP' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {hoveredPower.kind === 'POWER_UP' ? '▲ Power-Up' : '▼ Power-Down'}:{' '}
                {hoveredPower.name} ({hoveredPower.summary})
              </span>
            ) : (
              'Open US State · Claim for Free Land + Free Agent'
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
            <span className="font-mono-num">{hoveredTerritory.countyCount} counties</span>
            <span aria-hidden="true">·</span>
            <span>
              {hoveredOwnerTeam?.id === playerTeamId
                ? 'Active Team'
                : attackableSet.has(hoveredTerritory.id)
                  ? isAnnexMode
                    ? 'Click to Annex Free'
                    : hoveredOwnerTeam
                      ? 'Bordering · Invade or Switch Team'
                      : 'Bordering · Click to Claim'
                  : hoveredOwnerTeam
                    ? 'Click to Switch to This Team'
                    : 'Not Adjacent'}
            </span>
          </div>
        </div>
      )}

      {/* Map Legend with Brand Seal */}
      <div className="pointer-events-none hidden sm:flex items-center gap-3.5 absolute bottom-3 right-3 bg-[#0B111B]/92 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-slate-300 shadow-lg">
        <span className="flex items-center gap-1.5 pr-2.5 border-r border-white/10">
          <BrandLogo size={20} rounded="md" />
          <span className="font-display font-bold tracking-wide text-amber-300 text-xs">IMPERIALISM</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#F8FAFC] border border-slate-400" />
          Unclaimed
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 border border-amber-400 text-[8px] text-white font-bold flex items-center justify-center">
            ▲
          </span>
          Power-Up
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3.5 h-3.5 rounded-full bg-rose-700 border border-slate-900 text-[8px] text-white font-bold flex items-center justify-center">
            ▼
          </span>
          Power-Down
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs border border-dashed border-amber-400" />
          Target
        </span>
      </div>
    </div>
  );
};
