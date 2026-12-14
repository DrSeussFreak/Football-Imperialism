import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Crosshair,
  Dices,
  Download,
  FastForward,
  Flag,
  Lock,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  Swords,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { ImperialismMap, MapDisplayMode } from './components/ImperialismMap';
import { ImperialismSpinner, SpinnerMode } from './components/ImperialismSpinner';
import { MaddenField } from './components/MaddenField';
import { TeamCrest } from './components/TeamCrest';
import { TitleScreen } from './components/TitleScreen';
import { VictoryModal } from './components/VictoryModal';
import { exportRostersAsCSV, NFL_TEAMS, NFL_TEAM_MAP } from './data/nflTeams';
import { POWER_EFFECT_MAP } from './data/powerEffects';
import {
  AiSpoilTransfer,
  CampaignPhase,
  CampaignState,
  Difficulty,
  MatchResult,
  QuarterLength,
  RosterPlayer,
} from './types/game';
import {
  applyPowerEffectToTeam,
  buildEffectiveTeamMap,
  clearSavedCampaign,
  computeEmpireStandings,
  createInitialCampaign,
  decrementPowerEffectsForTeams,
  disperseTeamToFreeAgency,
  loadSavedCampaign,
  releasePlayerToFreeAgency,
  removePowerEffectFromTeam,
  runAiImperialismSkirmishes,
  saveCampaign,
  signBestFreeAgentToTeam,
  signFreeAgentToTeam,
  simulateQuickMatch,
  transferRandomPlayerFromLoserToWinner,
} from './utils/campaignEngine';
import { soundEngine } from './utils/soundEngine';
import {
  buildUSImperialismMap,
  getAttackableTerritories,
  getDefenderTeamId,
} from './utils/usMapBuilder';

type SidebarTab = 'COMMAND' | 'ROSTERS' | 'FREE_AGENCY' | 'STANDINGS' | 'FEED';
type FreeAgentPosFilter = 'ALL' | RosterPlayer['position'];
type FreeAgentSourceFilter = 'ALL' | 'NFL_FA' | 'DEFEATED' | string;

const FA_POSITIONS: FreeAgentPosFilter[] = [
  'ALL',
  'QB',
  'RB',
  'WR',
  'TE',
  'OL',
  'EDGE',
  'DT',
  'LB',
  'CB',
  'S',
];

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function App() {
  const mapData = useMemo(() => buildUSImperialismMap(), []);
  const totalTerritories = mapData.territoryList.length;

  const initialCampaign = useMemo(() => {
    return loadSavedCampaign(mapData) ?? createInitialCampaign('KC', 'PRO', 75, mapData);
  }, [mapData]);

  const [savedCampaign, setSavedCampaign] = useState<CampaignState | null>(initialCampaign);
  const [campaign, setCampaign] = useState<CampaignState | null>(initialCampaign);
  const [phase, setPhase] = useState<CampaignPhase>(() => {
    const ownedCount = Object.values(initialCampaign.ownership).filter(
      (id) => id === initialCampaign.playerTeamId
    ).length;
    if (ownedCount >= totalTerritories) return 'VICTORY';
    if (ownedCount === 0) return 'DEFEAT';
    if (initialCampaign.pendingBonusAnnexations > 0) return 'ANNEX_BONUS';
    return 'WAR_MAP';
  });
  const [selectedTerritoryId, setSelectedTerritoryId] = useState<string | null>(() => {
    const neighbors = getAttackableTerritories(
      initialCampaign.playerTeamId,
      initialCampaign.ownership,
      mapData
    );
    return neighbors[0] ?? null;
  });
  const [activeMatchTargetId, setActiveMatchTargetId] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<MapDisplayMode>('EMPIRES');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('COMMAND');
  const [rosterTeamId, setRosterTeamId] = useState<string>(initialCampaign.playerTeamId);
  const [faTargetTeamId, setFaTargetTeamId] = useState<string>(initialCampaign.playerTeamId);
  const [faPosFilter, setFaPosFilter] = useState<FreeAgentPosFilter>('ALL');
  const [faSourceFilter, setFaSourceFilter] = useState<FreeAgentSourceFilter>('ALL');
  const [faSearch, setFaSearch] = useState<string>('');
  const [faNotice, setFaNotice] = useState<string | null>(null);
  const [recentlyAnnexedId, setRecentlyAnnexedId] = useState<string | null>(null);
  const [spinnerMode, setSpinnerMode] = useState<SpinnerMode | null>(null);
  const [showRestartConfirm, setShowRestartConfirm] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(soundEngine.isMuted());

  // Persist campaign automatically on change
  useEffect(() => {
    if (campaign) {
      saveCampaign(campaign);
      setSavedCampaign(campaign);
    }
  }, [campaign]);

  const effectiveTeamMap = useMemo(
    () => buildEffectiveTeamMap(campaign?.teamRosters, campaign?.teamPowerEffects),
    [campaign?.teamRosters, campaign?.teamPowerEffects]
  );

  const effectiveTeams = useMemo(
    () => NFL_TEAMS.map((t) => effectiveTeamMap[t.id] ?? t),
    [effectiveTeamMap]
  );

  const attackableIds = useMemo(() => {
    if (!campaign) return [];
    return getAttackableTerritories(campaign.playerTeamId, campaign.ownership, mapData);
  }, [campaign, mapData]);

  const attackableSet = useMemo(() => new Set(attackableIds), [attackableIds]);

  const standings = useMemo(() => {
    if (!campaign) return [];
    return computeEmpireStandings(campaign.ownership, mapData);
  }, [campaign, mapData]);

  const playerStanding = useMemo(() => {
    if (!campaign) return { territories: 0, counties: 0 };
    return (
      standings.find((s) => s.teamId === campaign.playerTeamId) ?? {
        territories: 0,
        counties: 0,
      }
    );
  }, [campaign, standings]);

  const totalUSCounties = useMemo(
    () => mapData.territoryList.reduce((acc, t) => acc + t.countyCount, 0),
    [mapData]
  );

  // Start a brand-new campaign (with freshly randomized Power-Ups & Power-Downs)
  const handleStartNewCampaign = (
    teamId: string,
    difficulty: Difficulty,
    quarterLength: QuarterLength
  ) => {
    const prevPowers = campaign?.territoryPowers ?? savedCampaign?.territoryPowers;
    const fresh = createInitialCampaign(teamId, difficulty, quarterLength, mapData, prevPowers);
    setCampaign(fresh);
    setPhase('WAR_MAP');
    setSidebarTab('COMMAND');
    setRosterTeamId(teamId);
    setFaTargetTeamId(teamId);
    setFaNotice(null);
    setRecentlyAnnexedId(null);

    const neighbors = getAttackableTerritories(teamId, fresh.ownership, mapData);
    setSelectedTerritoryId(neighbors[0] ?? null);
  };

  // Restart the game immediately: return all players to their original teams, randomize power-ups & reset map to Week 1
  const handleRestartGame = () => {
    if (!campaign) return;
    soundEngine.playAnnex();
    clearSavedCampaign();
    const fresh = createInitialCampaign(
      campaign.playerTeamId,
      campaign.difficulty,
      campaign.quarterLength,
      mapData,
      campaign.territoryPowers
    );
    setCampaign(fresh);
    setSavedCampaign(fresh);
    setPhase('WAR_MAP');
    setSidebarTab('COMMAND');
    setActiveMatchTargetId(null);
    setSpinnerMode(null);
    setRosterTeamId(fresh.playerTeamId);
    setFaTargetTeamId(fresh.playerTeamId);
    setFaPosFilter('ALL');
    setFaSourceFilter('ALL');
    setFaSearch('');
    setFaNotice(null);
    setRecentlyAnnexedId(null);
    setShowRestartConfirm(false);

    const neighbors = getAttackableTerritories(fresh.playerTeamId, fresh.ownership, mapData);
    setSelectedTerritoryId(neighbors[0] ?? null);
  };

  // Resume saved campaign from localStorage
  const handleResumeCampaign = () => {
    if (!savedCampaign) return;
    setCampaign(savedCampaign);
    setRosterTeamId(savedCampaign.playerTeamId);
    setFaTargetTeamId(savedCampaign.playerTeamId);
    const ownedCount = Object.values(savedCampaign.ownership).filter(
      (id) => id === savedCampaign.playerTeamId
    ).length;
    if (ownedCount >= totalTerritories) {
      setPhase('VICTORY');
    } else if (ownedCount === 0) {
      setPhase('DEFEAT');
    } else if (savedCampaign.pendingBonusAnnexations > 0) {
      setPhase('ANNEX_BONUS');
    } else {
      setPhase('WAR_MAP');
    }
    const neighbors = getAttackableTerritories(
      savedCampaign.playerTeamId,
      savedCampaign.ownership,
      mapData
    );
    setSelectedTerritoryId(neighbors[0] ?? null);
  };

  // Handle clicking any territory on the US Map
  const handleSelectTerritory = (territoryId: string) => {
    if (!campaign) return;

    if (phase === 'ANNEX_BONUS') {
      if (!attackableSet.has(territoryId)) return;
      handleClaimBonusAnnexation(territoryId);
      return;
    }

    soundEngine.playClick();
    setSelectedTerritoryId(territoryId);
    const owner = campaign.ownership[territoryId];
    if (owner) {
      setRosterTeamId(owner);
    }
    setSidebarTab('COMMAND');
  };

  // Claim a free adjacent state/territory during Bonus Annexation mode
  const handleClaimBonusAnnexation = (territoryId: string) => {
    if (!campaign) return;
    soundEngine.playAnnex();

    const terr = mapData.territories[territoryId];
    const prevOwnerId = campaign.ownership[territoryId];
    const prevOwner = prevOwnerId ? effectiveTeamMap[prevOwnerId] : null;
    const playerTeam = effectiveTeamMap[campaign.playerTeamId];

    const updatedOwnership = {
      ...campaign.ownership,
      [territoryId]: campaign.playerTeamId,
    };

    const remaining = Math.max(0, campaign.pendingBonusAnnexations - 1);
    const ownedCount = Object.values(updatedOwnership).filter(
      (id) => id === campaign.playerTeamId
    ).length;

    let nextTeamRosters = { ...campaign.teamRosters };
    let nextFreeAgents = [...campaign.freeAgents];
    let nextPowerEffects = { ...(campaign.teamPowerEffects ?? {}) };
    const nextTerritoryPowers = { ...(campaign.territoryPowers ?? {}) };

    const newLog = [
      {
        id: `annex-${Date.now()}-${territoryId}`,
        week: campaign.week,
        type: 'ANNEX' as const,
        headline: `${playerTeam.name} annex ${terr.name}`,
        detail: prevOwner
          ? `Claimed from ${prevOwner.city} ${prevOwner.name} via Domination Bonus (+1 Free Agency signing unlocked).`
          : `Claimed open state of ${terr.name} via Domination Bonus (+1 Free Agency signing unlocked).`,
      },
      ...campaign.log,
    ];

    // If this unclaimed territory held a Power-Up or Power-Down, trigger it!
    const claimedPowerId = prevOwnerId === null ? nextTerritoryPowers[territoryId] : undefined;
    if (claimedPowerId) {
      delete nextTerritoryPowers[territoryId];
      const def = POWER_EFFECT_MAP[claimedPowerId];
      if (def) {
        nextPowerEffects = applyPowerEffectToTeam(campaign.playerTeamId, def.id, nextPowerEffects);
        if (def.kind === 'POWER_DOWN') {
          soundEngine.playTurnover();
        }
        newLog.unshift({
          id: `terr-pwr-${Date.now()}-${territoryId}`,
          week: campaign.week,
          type: def.kind === 'POWER_UP' ? ('UPGRADE' as const) : ('PLAYER_LOSS' as const),
          headline: `${playerTeam.abbr} triggered ${def.kind === 'POWER_UP' ? 'Power-Up' : 'Power-Down'}: ${def.name}`,
          detail: `Found on ${terr.name} — ${def.summary} for ${def.durationGames} games.`,
        });
      }
    }

    setRecentlyAnnexedId(territoryId);

    const nextAttackable = getAttackableTerritories(
      campaign.playerTeamId,
      updatedOwnership,
      mapData
    );

    const nextEliminated = new Set(campaign.eliminatedTeams ?? []);
    if (prevOwnerId) {
      const prevOwnerStillHasLand = Object.values(updatedOwnership).includes(prevOwnerId);
      if (!prevOwnerStillHasLand) {
        nextEliminated.add(prevOwnerId);
        const dispersed = disperseTeamToFreeAgency(prevOwnerId, nextTeamRosters, nextFreeAgents);
        nextTeamRosters = dispersed.nextTeamRosters;
        nextFreeAgents = dispersed.nextFreeAgents;
        if (dispersed.dispersedPlayers.length > 0 && prevOwner) {
          const topNames = dispersed.dispersedPlayers
            .slice(0, 3)
            .map((p) => p.name)
            .join(', ');
          newLog.unshift({
            id: `fa-disp-${Date.now()}-${prevOwnerId}`,
            week: campaign.week,
            type: 'FREE_AGENCY' as const,
            headline: `${prevOwner.abbr} whole roster enters Free Agency`,
            detail: `All ${dispersed.dispersedPlayers.length} ${prevOwner.name} players (${topNames}...) are now Free Agents.`,
          });
        }
      }
    }

    const nextCampaign: CampaignState = {
      ...campaign,
      ownership: updatedOwnership,
      eliminatedTeams: Array.from(nextEliminated),
      teamRosters: nextTeamRosters,
      freeAgents: nextFreeAgents,
      teamPowerEffects: nextPowerEffects,
      territoryPowers: nextTerritoryPowers,
      pendingBonusAnnexations: nextAttackable.length === 0 ? 0 : remaining,
      pendingFreeAgentPicks: (campaign.pendingFreeAgentPicks ?? 0) + 1,
      log: newLog.slice(0, 60),
    };

    setCampaign(nextCampaign);
    setFaNotice(
      `Expanded into ${terr.name} — unlocked +1 Free Agency signing (${nextCampaign.pendingFreeAgentPicks} available)!`
    );

    if (ownedCount >= totalTerritories) {
      setPhase('VICTORY');
    } else if (remaining <= 0 || nextAttackable.length === 0) {
      setPhase('WAR_MAP');
      setSelectedTerritoryId(nextAttackable[0] ?? null);
    }
  };

  // Claim an empty (unclaimed white) territory: grants the land + 1 Free Agency player pick + triggers any Power-Up/Power-Down!
  const handleClaimEmptyTerritory = (
    territoryId: string,
    options?: { openFreeAgency?: boolean; autoSignTopFA?: boolean }
  ) => {
    if (!campaign) return;
    if (campaign.ownership[territoryId] !== null) return;

    const terr = mapData.territories[territoryId];
    const playerTeam = effectiveTeamMap[campaign.playerTeamId];

    const updatedOwnership = {
      ...campaign.ownership,
      [territoryId]: campaign.playerTeamId,
    };

    let nextTeamRosters = { ...campaign.teamRosters };
    let nextFreeAgents = [...campaign.freeAgents];
    let nextPowerEffects = { ...(campaign.teamPowerEffects ?? {}) };
    const nextTerritoryPowers = { ...(campaign.territoryPowers ?? {}) };
    let pendingPicks = (campaign.pendingFreeAgentPicks ?? 0) + 1;
    let signedNotice: string | null = null;
    let triggeredPowerDown = false;

    const newLog = [
      {
        id: `empty-${Date.now()}-${territoryId}`,
        week: campaign.week,
        type: 'ANNEX' as const,
        headline: `${playerTeam.name} claim empty ${terr.name}`,
        detail: `Added ${terr.name} to your empire and unlocked +1 Free Agency player.`,
      },
      ...campaign.log,
    ];

    // Check if this unclaimed white state held one of the 5 Power-Ups or 2 Power-Downs!
    const claimedPowerId = nextTerritoryPowers[territoryId];
    if (claimedPowerId) {
      delete nextTerritoryPowers[territoryId];
      const def = POWER_EFFECT_MAP[claimedPowerId];
      if (def) {
        nextPowerEffects = applyPowerEffectToTeam(campaign.playerTeamId, def.id, nextPowerEffects);
        triggeredPowerDown = def.kind === 'POWER_DOWN';
        signedNotice = `${
          def.kind === 'POWER_UP' ? '▲ Power-Up' : '▼ Power-Down'
        } triggered on ${terr.name}: ${def.name} (${def.summary}) applied to ${playerTeam.name}!`;
        newLog.unshift({
          id: `terr-pwr-${Date.now()}-${territoryId}`,
          week: campaign.week,
          type: def.kind === 'POWER_UP' ? ('UPGRADE' as const) : ('PLAYER_LOSS' as const),
          headline: `${playerTeam.abbr} ${def.kind === 'POWER_UP' ? 'Power-Up' : 'Power-Down'}: ${def.name}`,
          detail: `Triggered by claiming ${terr.name} — ${def.summary} for ${def.durationGames} games.`,
        });
      }
    }

    if (options?.autoSignTopFA && nextFreeAgents.length > 0) {
      const topFA = nextFreeAgents[0];
      const res = signFreeAgentToTeam(
        campaign.playerTeamId,
        topFA.name,
        nextTeamRosters,
        nextFreeAgents
      );
      if (res.signedPlayer) {
        nextTeamRosters = res.nextTeamRosters;
        nextFreeAgents = res.nextFreeAgents;
        pendingPicks = Math.max(0, pendingPicks - 1);
        const signText = `Claimed ${terr.name} & signed ${res.signedPlayer.name} (${res.signedPlayer.ovr} OVR ${res.signedPlayer.position})${
          res.replacedPlayer ? ` · ${res.replacedPlayer.name} moved to Free Agency` : ''
        }`;
        signedNotice = signedNotice ? `${signedNotice} · ${signText}` : signText;
        newLog.unshift({
          id: `fa-sign-${Date.now()}-${res.signedPlayer.name}`,
          week: campaign.week,
          type: 'FREE_AGENCY' as const,
          headline: `${playerTeam.abbr} sign ${res.signedPlayer.name} (${res.signedPlayer.ovr} OVR)`,
          detail: `Empty-territory Free Agency reward${
            res.replacedPlayer ? ` — ${res.replacedPlayer.name} waived to Free Agency.` : '.'
          }`,
        });
      }
    }

    if (triggeredPowerDown) {
      soundEngine.playTurnover();
    } else {
      soundEngine.playAnnex();
    }
    setRecentlyAnnexedId(territoryId);

    const ownedCount = Object.values(updatedOwnership).filter(
      (id) => id === campaign.playerTeamId
    ).length;
    const nextAttackable = getAttackableTerritories(
      campaign.playerTeamId,
      updatedOwnership,
      mapData
    );

    const nextCampaign: CampaignState = {
      ...campaign,
      ownership: updatedOwnership,
      teamRosters: nextTeamRosters,
      freeAgents: nextFreeAgents,
      teamPowerEffects: nextPowerEffects,
      territoryPowers: nextTerritoryPowers,
      pendingFreeAgentPicks: pendingPicks,
      log: newLog.slice(0, 60),
    };

    setCampaign(nextCampaign);
    if (signedNotice) {
      setFaNotice(signedNotice);
    }

    if (ownedCount >= totalTerritories) {
      soundEngine.playTouchdown();
      setPhase('VICTORY');
      return;
    }

    if (options?.openFreeAgency) {
      setFaTargetTeamId(campaign.playerTeamId);
      setSidebarTab('FREE_AGENCY');
    } else if (selectedTerritoryId === territoryId) {
      setSelectedTerritoryId(nextAttackable[0] ?? territoryId);
    }
  };

  // Sign a Free Agent onto a target team (requires 1 earned pick from a win or territory expansion)
  const handleSignFreeAgent = (playerName: string, targetTeamId?: string): RosterPlayer | null => {
    if (!campaign) return null;
    const currentPicks = campaign.pendingFreeAgentPicks ?? 0;
    if (currentPicks <= 0) {
      soundEngine.playClick();
      setFaNotice('Win a game or expand into a territory to unlock 1 Free Agency signing.');
      return null;
    }

    const teamId = targetTeamId ?? faTargetTeamId ?? campaign.playerTeamId;
    const team = effectiveTeamMap[teamId] ?? NFL_TEAM_MAP[teamId];

    const res = signFreeAgentToTeam(
      teamId,
      playerName,
      campaign.teamRosters,
      campaign.freeAgents
    );
    if (!res.signedPlayer) return null;

    soundEngine.playFirstDown();
    const nextPicks = Math.max(0, currentPicks - 1);

    const picksSuffix =
      nextPicks > 0
        ? ` · ${nextPicks} signing ${nextPicks === 1 ? 'pick' : 'picks'} remaining`
        : ' · Signing pick used (win or expand for another)';
    const notice = `Signed ${res.signedPlayer.name} (${res.signedPlayer.ovr} OVR ${res.signedPlayer.position}) to ${team.name}${
      res.replacedPlayer ? ` · ${res.replacedPlayer.name} moved to Free Agency` : ''
    }${picksSuffix}`;
    setFaNotice(notice);

    const newLog = [
      {
        id: `fa-sign-${Date.now()}-${res.signedPlayer.name}`,
        week: campaign.week,
        type: 'FREE_AGENCY' as const,
        headline: `${team.abbr} sign ${res.signedPlayer.name} (${res.signedPlayer.ovr} OVR)`,
        detail: res.replacedPlayer
          ? `Added at ${res.signedPlayer.position}; ${res.replacedPlayer.name} waived to Free Agency.`
          : `Added at ${res.signedPlayer.position} from the NFL Free Agency pool.`,
      },
      ...campaign.log,
    ].slice(0, 50);

    setCampaign({
      ...campaign,
      teamRosters: res.nextTeamRosters,
      freeAgents: res.nextFreeAgents,
      pendingFreeAgentPicks: nextPicks,
      log: newLog,
    });

    return res.signedPlayer;
  };

  // Manually release a player from a team into Free Agency
  const handleReleasePlayer = (teamId: string, playerName: string) => {
    if (!campaign) return;
    const team = effectiveTeamMap[teamId] ?? NFL_TEAM_MAP[teamId];
    const res = releasePlayerToFreeAgency(
      teamId,
      playerName,
      campaign.teamRosters,
      campaign.freeAgents
    );
    if (!res.releasedPlayer) return;

    soundEngine.playClick();
    setFaNotice(`${res.releasedPlayer.name} released from ${team.name} into Free Agency`);

    setCampaign({
      ...campaign,
      teamRosters: res.nextTeamRosters,
      freeAgents: res.nextFreeAgents,
      log: [
        {
          id: `fa-rel-${Date.now()}-${res.releasedPlayer.name}`,
          week: campaign.week,
          type: 'FREE_AGENCY' as const,
          headline: `${team.abbr} release ${res.releasedPlayer.name}`,
          detail: `${res.releasedPlayer.name} (${res.releasedPlayer.ovr} OVR ${res.releasedPlayer.position}) entered Free Agency.`,
        },
        ...campaign.log,
      ].slice(0, 60),
    });
  };

  const handleRemovePowerEffect = (teamId: string, effectId: string) => {
    if (!campaign) return;
    const nextPowerEffects = removePowerEffectFromTeam(
      teamId,
      effectId,
      campaign.teamPowerEffects ?? {}
    );
    setCampaign({
      ...campaign,
      teamPowerEffects: nextPowerEffects,
    });
  };

  // Apply post-match results (from either live Madden match or Quick Sim)
  const applyMatchResult = (result: MatchResult) => {
    if (!campaign) return;

    const attackerId = result.attackerTeamId ?? campaign.playerTeamId;
    const playerTeam = effectiveTeamMap[attackerId] ?? NFL_TEAM_MAP[attackerId];
    const defenderTeam = effectiveTeamMap[result.defenderTeamId] ?? NFL_TEAM_MAP[result.defenderTeamId];
    const targetTerr = mapData.territories[result.targetTerritoryId];

    let nextOwnership = { ...campaign.ownership };
    const nextEliminated = new Set(campaign.eliminatedTeams ?? []);
    let nextTeamRosters = { ...campaign.teamRosters };
    let nextFreeAgents = [...campaign.freeAgents];
    const nextTeamRecords = { ...(campaign.teamRecords ?? {}) };
    const newEntries = [...campaign.log];
    let pendingBonus = 0;

    const bumpRecord = (teamId: string, didWin: boolean) => {
      const prev = nextTeamRecords[teamId] ?? { wins: 0, losses: 0 };
      nextTeamRecords[teamId] = {
        wins: prev.wins + (didWin ? 1 : 0),
        losses: prev.losses + (didWin ? 0 : 1),
      };
    };

    const disperseLoser = (loserId: string, contextLabel: string) => {
      const loserTeam = effectiveTeamMap[loserId] ?? NFL_TEAM_MAP[loserId];
      const dispersed = disperseTeamToFreeAgency(loserId, nextTeamRosters, nextFreeAgents);
      nextTeamRosters = dispersed.nextTeamRosters;
      nextFreeAgents = dispersed.nextFreeAgents;
      if (dispersed.dispersedPlayers.length > 0 && loserTeam) {
        const topStars = dispersed.dispersedPlayers
          .slice(0, 3)
          .map((p) => p.name)
          .join(', ');
        newEntries.unshift({
          id: `fa-disp-${Date.now()}-${loserId}-${Math.random().toString(36).slice(2, 5)}`,
          week: campaign.week,
          type: 'FREE_AGENCY',
          headline: `${loserTeam.abbr} whole roster enters Free Agency`,
          detail: `${contextLabel} — all ${dispersed.dispersedPlayers.length} ${loserTeam.name} players (${topStars}...) are now Free Agents!`,
        });
      }
      return dispersed.dispersedPlayers.length;
    };

    let dispersedNotice: string | null = null;
    const winnerId = result.won ? attackerId : result.defenderTeamId;
    const loserId = result.won ? result.defenderTeamId : attackerId;
    const winnerTeam = effectiveTeamMap[winnerId] ?? NFL_TEAM_MAP[winnerId];
    const loserTeam = effectiveTeamMap[loserId] ?? NFL_TEAM_MAP[loserId];
    bumpRecord(winnerId, true);
    bumpRecord(loserId, false);

    // AI automatically picks 1 random player from the losing team and puts them on the winning team
    let aiTransfer: AiSpoilTransfer | null = null;
    const stealRes = transferRandomPlayerFromLoserToWinner(
      winnerId,
      loserId,
      nextTeamRosters,
      nextFreeAgents
    );
    nextTeamRosters = stealRes.nextTeamRosters;
    nextFreeAgents = stealRes.nextFreeAgents;
    if (stealRes.transferredPlayer) {
      aiTransfer = {
        player: stealRes.transferredPlayer,
        fromTeamId: loserId,
        toTeamId: winnerId,
        replacedPlayer: stealRes.replacedPlayer,
      };
      newEntries.unshift({
        id: `ai-steal-${Date.now()}-${winnerId}-${stealRes.transferredPlayer.name}`,
        week: campaign.week,
        type: 'FREE_AGENCY',
        headline: `AI Pick: ${winnerTeam.abbr} take ${stealRes.transferredPlayer.name} (${stealRes.transferredPlayer.ovr} ${stealRes.transferredPlayer.position})`,
        detail: `AI randomly selected ${stealRes.transferredPlayer.name} from ${loserTeam.city} ${loserTeam.name} and added them to ${winnerTeam.city} ${winnerTeam.name}${
          stealRes.replacedPlayer
            ? ` (${stealRes.replacedPlayer.name} moved to Free Agency).`
            : '.'
        }`,
      });
    }

    const aiStealText = aiTransfer
      ? `AI picked ${aiTransfer.player.name} (${aiTransfer.player.ovr} OVR ${aiTransfer.player.position}) from ${loserTeam.abbr} → ${winnerTeam.abbr}! `
      : '';

    let aiFreeAgentSigning: { player: RosterPlayer; toTeamId: string } | null = null;

    if (result.won) {
      nextOwnership[result.targetTerritoryId] = attackerId;
      nextEliminated.add(result.defenderTeamId);
      setRecentlyAnnexedId(result.targetTerritoryId);

      newEntries.unshift({
        id: `win-${Date.now()}`,
        week: campaign.week,
        type: 'PLAYER_WIN',
        headline: `${playerTeam.abbr} defeats ${defenderTeam.abbr} ${result.stats.playerScore}–${result.stats.opponentScore}`,
        detail: `${targetTerr.name} annexed! ${aiStealText}Unlocked +1 Free Agency signing and sent remaining ${defenderTeam.name} players to Free Agency.`,
      });

      const count = disperseLoser(result.defenderTeamId, `${defenderTeam.name} lost to ${playerTeam.abbr}`);
      if (count > 0) {
        dispersedNotice = `${aiStealText}+1 Free Agency signing unlocked! Remaining ${count} ${defenderTeam.name} players entered Free Agency.`;
      } else {
        dispersedNotice = `${aiStealText}Victory over ${defenderTeam.city} ${defenderTeam.name} unlocked +1 Free Agency signing!`;
      }

      pendingBonus = 0;
    } else {
      nextEliminated.add(attackerId);
      const attackerOwnedList = Object.entries(nextOwnership)
        .filter(([, owner]) => owner === attackerId)
        .map(([tid]) => tid);

      const vulnerableOwned = attackerOwnedList.find((tid) => targetTerr.neighbors.includes(tid));
      const lostTerrId = vulnerableOwned ?? attackerOwnedList[0];

      if (lostTerrId) {
        nextOwnership[lostTerrId] = result.defenderTeamId;
        const lostTerr = mapData.territories[lostTerrId];
        setRecentlyAnnexedId(lostTerrId);
        newEntries.unshift({
          id: `loss-${Date.now()}`,
          week: campaign.week,
          type: 'PLAYER_LOSS',
          headline: `${defenderTeam.abbr} defeats ${playerTeam.abbr} ${result.stats.opponentScore}–${result.stats.playerScore}`,
          detail: `${defenderTeam.name} seize ${lostTerr.name}. ${aiStealText}Remaining ${playerTeam.abbr} players enter Free Agency.`,
        });
      }

      const count = disperseLoser(attackerId, `${playerTeam.name} lost to ${defenderTeam.abbr}`);

      // Player is NOT controlling the winning team (defenderTeam) — AI automatically signs the #1 Free Agent!
      const bestFaRes = signBestFreeAgentToTeam(winnerId, nextTeamRosters, nextFreeAgents);
      nextTeamRosters = bestFaRes.nextTeamRosters;
      nextFreeAgents = bestFaRes.nextFreeAgents;
      let aiFaText = '';
      if (bestFaRes.signedPlayer) {
        aiFreeAgentSigning = {
          player: bestFaRes.signedPlayer,
          toTeamId: winnerId,
        };
        aiFaText = `AI signed #1 Free Agent ${bestFaRes.signedPlayer.name} (${bestFaRes.signedPlayer.ovr} OVR ${bestFaRes.signedPlayer.position}) to ${winnerTeam.abbr}! `;
        newEntries.unshift({
          id: `ai-best-fa-${Date.now()}-${winnerId}-${bestFaRes.signedPlayer.name}`,
          week: campaign.week,
          type: 'FREE_AGENCY',
          headline: `AI FA Sign: ${winnerTeam.abbr} sign #1 FA ${bestFaRes.signedPlayer.name} (${bestFaRes.signedPlayer.ovr} ${bestFaRes.signedPlayer.position})`,
          detail: `Because ${winnerTeam.city} ${winnerTeam.name} are AI-controlled, they automatically signed the highest-rated player in Free Agency after winning.`,
        });
      }

      if (count > 0) {
        dispersedNotice = `${aiStealText}${aiFaText}Remaining ${count} ${playerTeam.name} players entered Free Agency.`;
      } else if (aiStealText || aiFaText) {
        dispersedNotice = `${aiStealText}${aiFaText}`.trim();
      }
    }

    // Only run background AI skirmishes if NOT in All-Teams Control mode
    if (!campaign.controlAllTeams) {
      const updatedTeamsMapForAi = buildEffectiveTeamMap(nextTeamRosters);
      const {
        updatedOwnership,
        entries: aiEntries,
        outcomes: aiOutcomes,
      } = runAiImperialismSkirmishes(
        nextOwnership,
        attackerId,
        campaign.week,
        mapData,
        updatedTeamsMapForAi
      );
      nextOwnership = updatedOwnership;
      for (const e of aiEntries) {
        newEntries.unshift(e);
      }
      for (const { winnerId: aiWinnerId, loserId: aiLoserId } of aiOutcomes) {
        nextEliminated.add(aiLoserId);
        const aiSteal = transferRandomPlayerFromLoserToWinner(
          aiWinnerId,
          aiLoserId,
          nextTeamRosters,
          nextFreeAgents
        );
        nextTeamRosters = aiSteal.nextTeamRosters;
        nextFreeAgents = aiSteal.nextFreeAgents;
        if (aiSteal.transferredPlayer) {
          const wTeam = NFL_TEAM_MAP[aiWinnerId];
          const lTeam = NFL_TEAM_MAP[aiLoserId];
          newEntries.unshift({
            id: `ai-skirmish-steal-${Date.now()}-${aiWinnerId}-${aiSteal.transferredPlayer.name}`,
            week: campaign.week,
            type: 'FREE_AGENCY',
            headline: `AI Pick: ${wTeam.abbr} take ${aiSteal.transferredPlayer.name} (${aiSteal.transferredPlayer.ovr} ${aiSteal.transferredPlayer.position})`,
            detail: `AI randomly moved ${aiSteal.transferredPlayer.name} from ${lTeam.name} to ${wTeam.name} after their border clash.`,
          });
        }
        disperseLoser(aiLoserId, `${NFL_TEAM_MAP[aiLoserId].name} lost a border battle`);
        // AI-controlled winning team automatically signs the #1 best Free Agent
        const aiBestFa = signBestFreeAgentToTeam(aiWinnerId, nextTeamRosters, nextFreeAgents);
        nextTeamRosters = aiBestFa.nextTeamRosters;
        nextFreeAgents = aiBestFa.nextFreeAgents;
        if (aiBestFa.signedPlayer) {
          const wTeam = NFL_TEAM_MAP[aiWinnerId];
          newEntries.unshift({
            id: `ai-skirmish-fa-${Date.now()}-${aiWinnerId}-${aiBestFa.signedPlayer.name}`,
            week: campaign.week,
            type: 'FREE_AGENCY',
            headline: `AI FA Sign: ${wTeam.abbr} sign #1 FA ${aiBestFa.signedPlayer.name} (${aiBestFa.signedPlayer.ovr} ${aiBestFa.signedPlayer.position})`,
            detail: `${wTeam.city} ${wTeam.name} automatically signed the top player in Free Agency after winning their border clash.`,
          });
        }
      }
    }

    // Any team wiped off the US map is dispersed to Free Agency
    const activeOwners = new Set(
      Object.values(nextOwnership).filter((id): id is string => id !== null)
    );
    for (const team of NFL_TEAMS) {
      if (!activeOwners.has(team.id)) {
        nextEliminated.add(team.id);
        disperseLoser(team.id, `${team.name} eliminated from the US map`);
      }
    }

    // Determine next active controlled team: if in All-Teams Control and active team lost all land, switch to the winner!
    let nextActiveTeamId = attackerId;
    const ownedAfterAttacker = Object.values(nextOwnership).filter((id) => id === attackerId).length;
    if (campaign.controlAllTeams && ownedAfterAttacker === 0) {
      const nextSurviving = activeOwners.has(winnerId)
        ? winnerId
        : Array.from(activeOwners)[0] ?? attackerId;
      nextActiveTeamId = nextSurviving;
    }

    const activeOwnedAfter = Object.values(nextOwnership).filter(
      (id) => id === nextActiveTeamId
    ).length;
    const nextAttackable = getAttackableTerritories(nextActiveTeamId, nextOwnership, mapData);

    let nextPowerEffects = decrementPowerEffectsForTeams(
      [attackerId, result.defenderTeamId],
      campaign.teamPowerEffects ?? {}
    );
    const nextTerritoryPowers = { ...(campaign.territoryPowers ?? {}) };
    if (result.won && campaign.ownership[result.targetTerritoryId] === null) {
      const claimedPowerId = nextTerritoryPowers[result.targetTerritoryId];
      if (claimedPowerId) {
        delete nextTerritoryPowers[result.targetTerritoryId];
        const def = POWER_EFFECT_MAP[claimedPowerId];
        if (def) {
          nextPowerEffects = applyPowerEffectToTeam(attackerId, def.id, nextPowerEffects);
          newEntries.unshift({
            id: `terr-pwr-${Date.now()}-${result.targetTerritoryId}`,
            week: campaign.week,
            type: def.kind === 'POWER_UP' ? ('UPGRADE' as const) : ('PLAYER_LOSS' as const),
            headline: `${playerTeam.abbr} ${def.kind === 'POWER_UP' ? 'Power-Up' : 'Power-Down'}: ${def.name}`,
            detail: `Triggered on ${targetTerr.name} — ${def.summary} for ${def.durationGames} games.`,
          });
        }
      }
    }

    const nextPendingFreeAgentPicks =
      (campaign.pendingFreeAgentPicks ?? 0) + (result.won ? 1 : 0);

    const updatedCampaign: CampaignState = {
      ...campaign,
      playerTeamId: nextActiveTeamId,
      teamRecords: nextTeamRecords,
      teamPowerEffects: nextPowerEffects,
      territoryPowers: nextTerritoryPowers,
      week: campaign.week + 1,
      wins: campaign.wins + (result.won ? 1 : 0),
      losses: campaign.losses + (result.won ? 0 : 1),
      pointsFor: campaign.pointsFor + result.stats.playerScore,
      pointsAgainst: campaign.pointsAgainst + result.stats.opponentScore,
      warChest: campaign.warChest + result.warChestEarned,
      ownership: nextOwnership,
      eliminatedTeams: Array.from(nextEliminated),
      teamRosters: nextTeamRosters,
      freeAgents: nextFreeAgents,
      pendingFreeAgentPicks: nextPendingFreeAgentPicks,
      pendingBonusAnnexations: 0,
      lastMatchSummary: {
        ...result,
        attackerTeamId: attackerId,
        aiTransfer,
        aiFreeAgentSigning,
      },
      log: newEntries.slice(0, 60),
    };

    setCampaign(updatedCampaign);
    setFaTargetTeamId(nextActiveTeamId);
    if (dispersedNotice) {
      setFaNotice(dispersedNotice);
    }
    setActiveMatchTargetId(null);

    if (activeOwnedAfter >= totalTerritories) {
      soundEngine.playTouchdown();
      setPhase('VICTORY');
    } else if (!campaign.controlAllTeams && activeOwnedAfter === 0) {
      soundEngine.playTurnover();
      setPhase('DEFEAT');
    } else if (pendingBonus > 0 && nextAttackable.length > 0 && nextActiveTeamId === attackerId) {
      setPhase('ANNEX_BONUS');
      setSidebarTab('COMMAND');
      setSelectedTerritoryId(null);
    } else {
      setPhase('WAR_MAP');
      setSelectedTerritoryId(nextAttackable[0] ?? null);
      if (dispersedNotice) {
        setFaSourceFilter(loserId);
        setFaSearch('');
        setSidebarTab('FREE_AGENCY');
      } else {
        setSidebarTab('COMMAND');
      }
    }
  };

  // Optional: Simulate 1 random border clash between any two bordering franchises on the map
  const handleSimRandomClash = () => {
    if (!campaign) return;
    const { updatedOwnership, entries, outcomes } = runAiImperialismSkirmishes(
      campaign.ownership,
      null,
      campaign.week,
      mapData,
      effectiveTeamMap,
      1
    );
    if (entries.length === 0) return;

    soundEngine.playAnnex();
    const nextEliminated = new Set(campaign.eliminatedTeams ?? []);
    let nextTeamRosters = { ...campaign.teamRosters };
    let nextFreeAgents = [...campaign.freeAgents];
    const newLog = [...entries, ...campaign.log];
    let lastNotice: string | null = null;

    let bonusPlayerPicks = 0;

    for (const { winnerId: clashWinnerId, loserId: clashLoserId } of outcomes) {
      nextEliminated.add(clashLoserId);
      const winnerTeam = effectiveTeamMap[clashWinnerId] ?? NFL_TEAM_MAP[clashWinnerId];
      const loserTeam = effectiveTeamMap[clashLoserId] ?? NFL_TEAM_MAP[clashLoserId];

      const aiSteal = transferRandomPlayerFromLoserToWinner(
        clashWinnerId,
        clashLoserId,
        nextTeamRosters,
        nextFreeAgents
      );
      nextTeamRosters = aiSteal.nextTeamRosters;
      nextFreeAgents = aiSteal.nextFreeAgents;

      let stealSummary = '';
      if (aiSteal.transferredPlayer) {
        stealSummary = `AI picked ${aiSteal.transferredPlayer.name} (${aiSteal.transferredPlayer.ovr} OVR ${aiSteal.transferredPlayer.position}) from ${loserTeam.abbr} → ${winnerTeam.abbr}! `;
        newLog.unshift({
          id: `ai-clash-steal-${Date.now()}-${clashWinnerId}-${aiSteal.transferredPlayer.name}`,
          week: campaign.week,
          type: 'FREE_AGENCY',
          headline: `AI Pick: ${winnerTeam.abbr} take ${aiSteal.transferredPlayer.name} (${aiSteal.transferredPlayer.ovr} ${aiSteal.transferredPlayer.position})`,
          detail: `AI randomly selected ${aiSteal.transferredPlayer.name} from ${loserTeam.name} and put them on ${winnerTeam.name}.`,
        });
      }

      const dispersed = disperseTeamToFreeAgency(clashLoserId, nextTeamRosters, nextFreeAgents);
      nextTeamRosters = dispersed.nextTeamRosters;
      nextFreeAgents = dispersed.nextFreeAgents;

      let aiFaSummary = '';
      if (clashWinnerId !== campaign.playerTeamId) {
        // Not controlling the winning team — AI automatically signs the #1 player in Free Agency!
        const bestFaRes = signBestFreeAgentToTeam(clashWinnerId, nextTeamRosters, nextFreeAgents);
        nextTeamRosters = bestFaRes.nextTeamRosters;
        nextFreeAgents = bestFaRes.nextFreeAgents;
        if (bestFaRes.signedPlayer) {
          aiFaSummary = `AI signed #1 FA ${bestFaRes.signedPlayer.name} (${bestFaRes.signedPlayer.ovr} OVR ${bestFaRes.signedPlayer.position}) to ${winnerTeam.abbr}! `;
          newLog.unshift({
            id: `ai-clash-fa-${Date.now()}-${clashWinnerId}-${bestFaRes.signedPlayer.name}`,
            week: campaign.week,
            type: 'FREE_AGENCY',
            headline: `AI FA Sign: ${winnerTeam.abbr} sign #1 FA ${bestFaRes.signedPlayer.name} (${bestFaRes.signedPlayer.ovr} ${bestFaRes.signedPlayer.position})`,
            detail: `${winnerTeam.city} ${winnerTeam.name} automatically signed the best player in Free Agency after winning their clash.`,
          });
        }
      } else {
        bonusPlayerPicks += 1;
        aiFaSummary = `+1 Free Agency signing unlocked for ${winnerTeam.abbr}! `;
      }

      if (dispersed.dispersedPlayers.length > 0) {
        lastNotice = `${stealSummary}${aiFaSummary}Remaining ${dispersed.dispersedPlayers.length} ${loserTeam.name} players entered Free Agency.`;
        newLog.unshift({
          id: `fa-disp-${Date.now()}-${clashLoserId}`,
          week: campaign.week,
          type: 'FREE_AGENCY',
          headline: `${loserTeam.abbr} remaining roster enters Free Agency`,
          detail: `${loserTeam.name} lost a border battle — ${dispersed.dispersedPlayers.length} players are now Free Agents!`,
        });
      } else if (stealSummary || aiFaSummary) {
        lastNotice = `${stealSummary}${aiFaSummary}`.trim();
      }
    }

    const activeOwners = new Set(
      Object.values(updatedOwnership).filter((id): id is string => id !== null)
    );
    let nextActiveTeamId = campaign.playerTeamId;
    if (!activeOwners.has(nextActiveTeamId)) {
      nextActiveTeamId = Array.from(activeOwners)[0] ?? campaign.playerTeamId;
    }

    setCampaign({
      ...campaign,
      playerTeamId: nextActiveTeamId,
      week: campaign.week + 1,
      ownership: updatedOwnership,
      eliminatedTeams: Array.from(nextEliminated),
      teamRosters: nextTeamRosters,
      freeAgents: nextFreeAgents,
      pendingFreeAgentPicks: (campaign.pendingFreeAgentPicks ?? 0) + bonusPlayerPicks,
      log: newLog.slice(0, 60),
    });
    if (lastNotice) {
      setFaNotice(lastNotice);
    }
  };

  // Launch Playable Madden Match against a bordering territory
  const handleLaunchMatchFor = (territoryId: string) => {
    if (!campaign || !attackableSet.has(territoryId)) return;
    soundEngine.playHike();
    setSelectedTerritoryId(territoryId);
    setActiveMatchTargetId(territoryId);
    setPhase('MATCH_PLAY');
  };

  const handleLaunchMatch = () => {
    if (!selectedTerritoryId) return;
    handleLaunchMatchFor(selectedTerritoryId);
  };

  // Run Instant Quick Sim Match against a bordering territory
  const handleQuickSimFor = (territoryId: string) => {
    if (!campaign || !attackableSet.has(territoryId)) return;
    const defenderId = getDefenderTeamId(
      territoryId,
      campaign.ownership,
      campaign.playerTeamId,
      mapData
    );
    const terr = mapData.territories[territoryId];
    const currentOwner = campaign.ownership[territoryId];
    const isCapital = currentOwner !== null && currentOwner === terr.homeTeamId;

    const result = simulateQuickMatch(
      campaign.playerTeamId,
      defenderId,
      territoryId,
      campaign.upgrades,
      campaign.difficulty,
      isCapital,
      effectiveTeamMap
    );
    if (result.won) {
      soundEngine.playAnnex();
    } else {
      soundEngine.playTurnover();
    }
    applyMatchResult(result);
  };

  const handleQuickSim = () => {
    if (!selectedTerritoryId) return;
    handleQuickSimFor(selectedTerritoryId);
  };

  const handleSwitchActiveFranchise = (teamId: string, preferredTargetId?: string) => {
    if (!campaign) return;
    soundEngine.playClick();
    const neighbors = getAttackableTerritories(teamId, campaign.ownership, mapData);
    setCampaign({
      ...campaign,
      playerTeamId: teamId,
    });
    setRosterTeamId(teamId);
    setFaTargetTeamId(teamId);
    if (preferredTargetId && neighbors.includes(preferredTargetId)) {
      setSelectedTerritoryId(preferredTargetId);
    } else {
      setSelectedTerritoryId(neighbors[0] ?? teamId);
    }
    setSidebarTab('COMMAND');
    setPhase('WAR_MAP');
  };

  // Swap sides in a bordering matchup so the user can play EITHER team in the battle!
  const handleSwapMatchupSides = (defenderTeamId: string, currentTargetTerrId: string) => {
    if (!campaign) return;
    const defenderNeighbors = getAttackableTerritories(defenderTeamId, campaign.ownership, mapData);
    const attackerTerr = mapData.territories[currentTargetTerrId]?.neighbors.find(
      (nId) => campaign.ownership[nId] === campaign.playerTeamId
    );
    handleSwitchActiveFranchise(defenderTeamId, attackerTerr ?? defenderNeighbors[0]);
  };

  const handleResetWheel = () => {
    if (!campaign) return;
    setCampaign({
      ...campaign,
      eliminatedTeams: [],
    });
  };

  const handleDownloadCSV = () => {
    soundEngine.playClick();
    triggerDownload(
      'madden_27_rosters_ratings.csv',
      exportRostersAsCSV(effectiveTeams),
      'text/csv;charset=utf-8'
    );
  };

  const handleDownloadJSON = () => {
    soundEngine.playClick();
    const payload = effectiveTeams.map((t) => ({
      team: `${t.city} ${t.name}`,
      abbr: t.abbr,
      conference: t.conference,
      division: t.division,
      ratings: { ovr: t.ovr, offense: t.offense, defense: t.defense, speed: t.speed },
      roster: t.roster,
    }));
    triggerDownload(
      'madden_27_rosters_ratings.json',
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  // Render Title Screen
  if (phase === 'TITLE_MENU' || !campaign) {
    return (
      <TitleScreen
        savedCampaign={savedCampaign}
        onStartNewCampaign={handleStartNewCampaign}
        onResumeCampaign={handleResumeCampaign}
      />
    );
  }

  const playerTeam = effectiveTeamMap[campaign.playerTeamId] ?? NFL_TEAM_MAP[campaign.playerTeamId];

  // Render Live Playable Madden Match View
  if (phase === 'MATCH_PLAY' && activeMatchTargetId) {
    const defenderTeamId = getDefenderTeamId(
      activeMatchTargetId,
      campaign.ownership,
      campaign.playerTeamId,
      mapData
    );
    const opponentTeam = effectiveTeamMap[defenderTeamId] ?? NFL_TEAM_MAP[defenderTeamId];
    const targetTerr = mapData.territories[activeMatchTargetId];
    const currentOwner = campaign.ownership[activeMatchTargetId];
    const isOpponentCapital = currentOwner !== null && currentOwner === targetTerr.homeTeamId;

    return (
      <MaddenField
        playerTeam={playerTeam}
        opponentTeam={opponentTeam}
        playerEffects={campaign.teamPowerEffects?.[playerTeam.id] ?? []}
        opponentEffects={campaign.teamPowerEffects?.[opponentTeam.id] ?? []}
        targetTerritoryName={targetTerr.name}
        targetTerritoryId={activeMatchTargetId}
        isOpponentCapital={isOpponentCapital}
        difficulty={campaign.difficulty}
        quarterLength={campaign.quarterLength}
        upgrades={campaign.upgrades}
        onFinishMatch={applyMatchResult}
        onForfeit={() => {
          setActiveMatchTargetId(null);
          setPhase('WAR_MAP');
        }}
      />
    );
  }

  // Selected Territory Inspection Data
  const selectedGeo = selectedTerritoryId ? mapData.territories[selectedTerritoryId] : null;
  const selectedOwnerId = selectedTerritoryId ? campaign.ownership[selectedTerritoryId] : null;
  const selectedOwnerTeam = selectedOwnerId ? effectiveTeamMap[selectedOwnerId] : null;
  const selectedDefenderId = selectedTerritoryId
    ? getDefenderTeamId(selectedTerritoryId, campaign.ownership, campaign.playerTeamId, mapData)
    : null;
  const selectedDefenderTeam = selectedDefenderId ? effectiveTeamMap[selectedDefenderId] : null;
  const isSelectedAttackable = selectedTerritoryId ? attackableSet.has(selectedTerritoryId) : false;
  const isSelectedOwn = selectedOwnerId === campaign.playerTeamId;
  const isSelectedUnclaimed = selectedOwnerId === null;
  const isSelectedCapital =
    selectedGeo !== null && selectedOwnerId !== null && selectedOwnerId === selectedGeo.homeTeamId;

  const inspectedRosterTeam = effectiveTeamMap[rosterTeamId] ?? playerTeam;
  const faTargetTeam = effectiveTeamMap[faTargetTeamId] ?? playerTeam;
  const freeAgents = campaign.freeAgents ?? [];
  const availableSigningPicks = campaign.pendingFreeAgentPicks ?? 0;
  const defeatedFreeAgentsCount = freeAgents.filter((p) => Boolean(p.formerTeamId)).length;
  const nflFreeAgentsCount = freeAgents.length - defeatedFreeAgentsCount;
  const topFreeAgent = freeAgents[0] ?? null;

  const defeatedTeamCounts: Record<string, number> = {};
  for (const p of freeAgents) {
    if (p.formerTeamId) {
      defeatedTeamCounts[p.formerTeamId] = (defeatedTeamCounts[p.formerTeamId] ?? 0) + 1;
    }
  }
  const defeatedTeamsInFA = Object.entries(defeatedTeamCounts)
    .map(([teamId, count]) => ({
      teamId,
      team: effectiveTeamMap[teamId] ?? NFL_TEAM_MAP[teamId],
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const filteredFreeAgents = freeAgents.filter((p) => {
    if (faSourceFilter === 'NFL_FA' && p.formerTeamId) return false;
    if (faSourceFilter === 'DEFEATED' && !p.formerTeamId) return false;
    if (
      faSourceFilter !== 'ALL' &&
      faSourceFilter !== 'NFL_FA' &&
      faSourceFilter !== 'DEFEATED' &&
      p.formerTeamId !== faSourceFilter
    ) {
      return false;
    }
    if (faPosFilter !== 'ALL' && p.position !== faPosFilter) return false;
    if (faSearch.trim()) {
      const q = faSearch.trim().toLowerCase();
      const teamMatch = p.formerTeamId?.toLowerCase().includes(q) ?? false;
      if (!p.name.toLowerCase().includes(q) && !p.position.toLowerCase().includes(q) && !teamMatch) {
        return false;
      }
    }
    return true;
  });

  const activeTeamRecord = campaign.teamRecords?.[campaign.playerTeamId] ?? { wins: 0, losses: 0 };

  const effPlayerOvr = Math.min(
    99,
    Math.round(
      playerTeam.ovr +
        (campaign.upgrades.offenseBoost +
          campaign.upgrades.defenseBoost +
          campaign.upgrades.speedBoost) *
          0.35
    )
  );

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#0B111B] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="border-b border-white/10 bg-[#0E1624] px-3 sm:px-6 py-2.5 sm:py-3 safe-top">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2 sm:gap-8 min-w-0">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setPhase('TITLE_MENU');
            }}
            className="flex items-center gap-2 sm:gap-2.5 font-display text-base sm:text-2xl font-extrabold tracking-wide text-white whitespace-nowrap min-w-0 cursor-pointer hover:text-amber-400 transition-colors"
          >
            <BrandLogo size={32} />
            <span className="hidden sm:inline">FOOTBALL IMPERIALISM</span>
            <span className="sm:hidden truncate">IMPERIALISM</span>
          </button>

          {/* Zone 2: 5 Clean Single-line Text Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'COMMAND', label: 'War Room' },
                { id: 'ROSTERS', label: 'Rosters' },
                { id: 'FREE_AGENCY', label: 'Free Agency' },
                { id: 'STANDINGS', label: 'Empires' },
                { id: 'FEED', label: 'Campaign Log' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSidebarTab(item.id);
                }}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  sidebarTab === item.id
                    ? 'text-amber-400 border-b-2 border-amber-400'
                    : item.id === 'FREE_AGENCY' && (campaign.pendingFreeAgentPicks ?? 0) > 0
                      ? 'text-emerald-400 hover:text-emerald-300 font-semibold'
                      : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.id === 'FREE_AGENCY' && availableSigningPicks > 0
                  ? `${item.label} (${availableSigningPicks})`
                  : item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Campaign Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowRestartConfirm(true);
              }}
              title="Reset the US map and put all players back on their original NFL teams"
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-rose-950/55 hover:bg-rose-900/70 text-rose-200 text-xs font-semibold border border-rose-500/35 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restart Game</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setPhase('TITLE_MENU');
              }}
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-[#1A263D] hover:bg-[#233250] text-slate-100 text-xs font-semibold border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Game
            </button>
          </div>
        </div>
      </header>

      {/* Main 1440px War Room Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-4 sm:pt-5 pb-24 md:pb-5 flex flex-col gap-4 sm:gap-5 min-w-0">
        {/* Top Empire Status Bar — Instant All-32-Teams Switcher */}
        <section className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 pb-3.5 sm:pb-4 border-b border-white/10 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 w-full sm:w-auto flex-1">
            <TeamCrest team={playerTeam} size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <select
                  value={campaign.playerTeamId}
                  onChange={(e) => handleSwitchActiveFranchise(e.target.value)}
                  aria-label="Switch active controlled NFL team"
                  className="w-full sm:w-auto max-w-full min-w-0 bg-[#111A2B] hover:bg-[#162238] border border-amber-400/45 rounded-lg px-2.5 sm:px-3 py-1 font-display text-base sm:text-xl font-extrabold text-white tracking-wide focus:outline-none focus:border-amber-400 cursor-pointer truncate"
                >
                  {standings.map((row) => {
                    const t = effectiveTeamMap[row.teamId] ?? NFL_TEAM_MAP[row.teamId];
                    return (
                      <option key={row.teamId} value={row.teamId}>
                        {t.city} {t.name} ({row.territories} reg · {t.ovr} OVR)
                      </option>
                    );
                  })}
                </select>
                <span className="text-[11px] font-semibold text-emerald-400 whitespace-nowrap">
                  Controlling All {standings.length} Active Teams
                </span>
              </div>
              <div className="text-[11px] sm:text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num">
                <span>Week {campaign.week}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {playerTeam.abbr} {activeTeamRecord.wins}–{activeTeamRecord.losses}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400 font-semibold">
                  {playerStanding.territories}/{totalTerritories} Regions
                </span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">
                  {playerStanding.counties.toLocaleString()} / {totalUSCounties.toLocaleString()} Counties
                </span>
              </div>
            </div>
          </div>

          {/* Map Layer Mode Filter, Spinners, Free Agency & Audio Toggle */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto min-w-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSpinnerMode('TARGET');
              }}
              className="px-2.5 sm:px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>Spin Target</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSpinnerMode('FRANCHISE');
              }}
              className="px-2.5 sm:px-3.5 py-2 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] text-amber-300 font-semibold text-xs border border-amber-400/35 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>
                {NFL_TEAMS.length - (campaign.eliminatedTeams?.length ?? 0) === NFL_TEAMS.length
                  ? '32-Team Wheel'
                  : `Wheel (${Math.max(
                      0,
                      NFL_TEAMS.length - (campaign.eliminatedTeams?.length ?? 0)
                    )}/32)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setFaTargetTeamId(campaign.playerTeamId);
                setSidebarTab('FREE_AGENCY');
              }}
              className={`px-2.5 sm:px-3.5 py-2 rounded-lg font-semibold text-xs border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                sidebarTab === 'FREE_AGENCY'
                  ? 'bg-emerald-600 text-white border-emerald-400'
                  : availableSigningPicks > 0
                    ? 'bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border-emerald-500/45'
                    : 'bg-[#172338] hover:bg-[#1F2F4B] text-slate-200 border-white/15'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>
                {availableSigningPicks > 0
                  ? `FA · ${availableSigningPicks} ${availableSigningPicks === 1 ? 'Pick' : 'Picks'}`
                  : `FA (${freeAgents.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMuted(soundEngine.toggleMute())}
              className="p-2 rounded-lg bg-[#111A2B] border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <div className="w-full sm:w-auto grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-[#111A2B] border border-white/10 rounded-lg min-w-0">
              {(
                [
                  { id: 'EMPIRES', label: 'Empires', fullLabel: 'Current Empires' },
                  { id: 'ORIGINAL', label: 'Home States', fullLabel: 'Home States' },
                  { id: 'STRENGTH', label: 'Team OVR', fullLabel: 'Madden 27 OVR' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setDisplayMode(mode.id);
                  }}
                  className={`px-2 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                    displayMode === mode.id
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{mode.label}</span>
                  <span className="hidden sm:inline">{mode.fullLabel}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 12-Column Interactive Map + Command Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Columns: Interactive US Football Imperialism State Map */}
          <div className="lg:col-span-8 flex flex-col gap-3">
            <ImperialismMap
              mapData={mapData}
              ownership={campaign.ownership}
              playerTeamId={campaign.playerTeamId}
              attackableIds={attackableIds}
              selectedTerritoryId={selectedTerritoryId}
              phase={phase}
              displayMode={displayMode}
              recentlyAnnexedId={recentlyAnnexedId}
              teamsMap={effectiveTeamMap}
              territoryPowers={campaign.territoryPowers ?? {}}
              onSelectTerritory={handleSelectTerritory}
            />

            {/* Last Match Recap & Free Agency Dispersal Strip */}
            {campaign.lastMatchSummary && (() => {
              const lastAttackerId = campaign.lastMatchSummary.attackerTeamId ?? campaign.playerTeamId;
              const lastAttacker = effectiveTeamMap[lastAttackerId] ?? NFL_TEAM_MAP[lastAttackerId];
              const lastDefender =
                effectiveTeamMap[campaign.lastMatchSummary.defenderTeamId] ??
                NFL_TEAM_MAP[campaign.lastMatchSummary.defenderTeamId];
              const lastLoser = campaign.lastMatchSummary.won ? lastDefender : lastAttacker;
              const lastWinner = campaign.lastMatchSummary.won ? lastAttacker : lastDefender;
              const lastAiTransfer = campaign.lastMatchSummary.aiTransfer;
              const lastAiFaSign = campaign.lastMatchSummary.aiFreeAgentSigning;
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#101827] border border-white/10 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-300">
                    <span className="font-semibold text-emerald-400">
                      {campaign.lastMatchSummary.won
                        ? `${lastAttacker.abbr} Defeated ${lastDefender.abbr}`
                        : `${lastDefender.abbr} Defeated ${lastAttacker.abbr}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num text-white">
                      {lastAttacker.abbr} {campaign.lastMatchSummary.stats.playerScore} –{' '}
                      {campaign.lastMatchSummary.stats.opponentScore} {lastDefender.abbr}
                    </span>
                    {lastAiTransfer && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-sky-300 font-semibold">
                          AI Pick: {lastAiTransfer.player.name} ({lastAiTransfer.player.ovr}{' '}
                          {lastAiTransfer.player.position}) {lastLoser.abbr} → {lastWinner.abbr}
                        </span>
                      </>
                    )}
                    {lastAiFaSign && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-violet-300 font-semibold">
                          AI Signed #1 FA: {lastAiFaSign.player.name} ({lastAiFaSign.player.ovr}{' '}
                          {lastAiFaSign.player.position}) → {lastWinner.abbr}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300 font-semibold">
                      Rest of {lastLoser.name} → Free Agency
                    </span>
                    {campaign.lastMatchSummary.won && availableSigningPicks > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-300 font-semibold">
                          +1 FA Signing Ready
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {lastAiTransfer && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setRosterTeamId(lastWinner.id);
                          setSidebarTab('ROSTERS');
                        }}
                        className="text-sky-300 hover:text-sky-200 font-semibold whitespace-nowrap cursor-pointer"
                      >
                        View {lastWinner.abbr} Roster
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setFaSourceFilter(lastLoser.id);
                        setFaSearch('');
                        setFaTargetTeamId(campaign.playerTeamId);
                        setSidebarTab('FREE_AGENCY');
                      }}
                      className="text-emerald-400 hover:text-emerald-300 font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {availableSigningPicks > 0
                        ? `Sign 1 Player from Free Agency →`
                        : `View ${lastLoser.abbr} Players in Free Agency →`}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Right 4 Columns: Tactical Command / Rosters / Free Agency / Standings / Log */}
          <aside className="lg:col-span-4 min-w-0 bg-[#111A2B] border border-white/10 rounded-xl p-3.5 sm:p-5 flex flex-col gap-4">
            {/* Mobile Tab Switcher */}
            <div className="flex md:hidden items-center gap-1 p-1 bg-[#0B111B] rounded-lg border border-white/10 overflow-x-auto">
              {(
                [
                  { id: 'COMMAND', label: 'Command' },
                  { id: 'ROSTERS', label: 'Rosters' },
                  { id: 'FREE_AGENCY', label: 'Free Agency' },
                  { id: 'STANDINGS', label: 'Empires' },
                  { id: 'FEED', label: 'Log' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSidebarTab(t.id)}
                  className={`flex-1 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    sidebarTab === t.id ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  {t.id === 'FREE_AGENCY' && availableSigningPicks > 0
                    ? `FA (${availableSigningPicks})`
                    : t.label}
                </button>
              ))}
            </div>

            {/* BONUS ANNEXATION MODE PANEL */}
            {phase === 'ANNEX_BONUS' ? (
              <div className="space-y-4">
                <div className="pb-4 border-b border-white/10">
                  <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5" />
                    <span>Domination Bonus Unlocked</span>
                  </div>
                  <h2 className="font-display text-3xl font-extrabold text-white tracking-wide mt-1">
                    Annex {campaign.pendingBonusAnnexations} Adjacent{' '}
                    {campaign.pendingBonusAnnexations === 1 ? 'State' : 'States'}
                  </h2>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    Your decisive victory broke enemy morale along the border. Click any glowing green state on the US map—or pick one below—to annex it immediately.
                  </p>
                </div>

                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {attackableIds.map((tid) => {
                    const terr = mapData.territories[tid];
                    const ownerId = campaign.ownership[tid];
                    const owner = ownerId ? NFL_TEAM_MAP[ownerId] : null;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => handleClaimBonusAnnexation(tid)}
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-lg bg-[#0C1422] hover:bg-emerald-950/60 border border-emerald-500/35 hover:border-emerald-400 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {owner ? (
                            <TeamCrest team={owner} size={32} />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#F8FAFC] text-slate-900 font-display font-extrabold text-xs flex items-center justify-center shrink-0">
                              {terr.stateCode}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate">
                              {terr.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {owner ? `Held by ${owner.name}` : 'Unclaimed White State'} · {terr.countyCount} counties
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-emerald-400 whitespace-nowrap shrink-0 flex items-center gap-0.5">
                          Annex <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : sidebarTab === 'COMMAND' ? (
              /* WAR ROOM INVASION BRIEFING */
              selectedGeo && selectedDefenderTeam ? (
                <div className="space-y-4">
                  <div className="pb-4 border-b border-white/10">
                    <div className="text-xs text-slate-400 flex items-center justify-between">
                      <span>
                        {selectedGeo.homeTeamId
                          ? NFL_TEAM_MAP[selectedGeo.homeTeamId].stadium
                          : 'Open US Expansion State'}
                      </span>
                      <span className="font-mono-num">{selectedGeo.countyCount} counties</span>
                    </div>
                    <h2 className="font-display text-3xl font-extrabold text-white tracking-wide mt-1">
                      {selectedGeo.name}
                    </h2>
                    <div className="text-xs text-slate-300 mt-1 flex items-center gap-1.5">
                      {selectedOwnerTeam ? (
                        <>
                          <span>Controlled by</span>
                          <span className="font-semibold text-white">
                            {selectedOwnerTeam.city} {selectedOwnerTeam.name}
                          </span>
                          {isSelectedCapital && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-400 font-semibold">Home State</span>
                            </>
                          )}
                        </>
                      ) : (
                        <span>
                          Unclaimed White State · Defended by {selectedDefenderTeam.city}{' '}
                          {selectedDefenderTeam.name} frontier squad
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Matchup Comparison */}
                  {!isSelectedOwn ? (
                    <>
                      <div className="grid grid-cols-3 items-center gap-2 bg-[#0B111B] border border-white/10 rounded-xl p-3.5 text-center">
                        <div className="flex flex-col items-center">
                          <TeamCrest team={playerTeam} size={38} />
                          <span className="font-display text-base font-bold text-white mt-1">
                            {playerTeam.abbr}
                          </span>
                          <span className="font-mono-num text-xs text-amber-400 font-bold">
                            OVR {effPlayerOvr}
                          </span>
                        </div>

                        <div className="flex flex-col items-center gap-1">
                          <Swords className="w-5 h-5 text-slate-400" />
                          <span className="text-[11px] font-semibold text-slate-400">VS</span>
                          {isSelectedAttackable && !isSelectedUnclaimed && selectedOwnerTeam && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSwapMatchupSides(selectedOwnerTeam.id, selectedGeo.id)
                              }
                              title={`Play as ${selectedOwnerTeam.name} instead`}
                              className="mt-0.5 px-2 py-0.5 rounded bg-[#172338] hover:bg-[#1F2F4B] border border-white/15 text-[10px] font-semibold text-amber-300 flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span>Swap</span>
                            </button>
                          )}
                        </div>

                        <div className="flex flex-col items-center">
                          <TeamCrest team={selectedDefenderTeam} size={38} />
                          <span className="font-display text-base font-bold text-white mt-1">
                            {selectedDefenderTeam.abbr}
                          </span>
                          <span className="font-mono-num text-xs text-slate-300 font-bold">
                            OVR {selectedDefenderTeam.ovr}
                          </span>
                        </div>
                      </div>

                      {/* Active Power-Ups & Power-Downs on Matchup Teams */}
                      {(() => {
                        const atkFx = campaign.teamPowerEffects?.[playerTeam.id] ?? [];
                        const defFx = campaign.teamPowerEffects?.[selectedDefenderTeam.id] ?? [];
                        if (atkFx.length === 0 && defFx.length === 0) return null;
                        return (
                          <div className="rounded-lg bg-[#0B111B] border border-white/10 p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
                              <span>Active Power-Ups & Power-Downs</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {atkFx.map((act) => {
                                const def = POWER_EFFECT_MAP[act.effectId];
                                if (!def) return null;
                                const isUp = def.kind === 'POWER_UP';
                                return (
                                  <button
                                    key={`atk-${act.effectId}`}
                                    type="button"
                                    onClick={() => handleRemovePowerEffect(playerTeam.id, act.effectId)}
                                    title="Click to remove"
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 cursor-pointer ${
                                      isUp
                                        ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                        : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                                    }`}
                                  >
                                    <span>
                                      {playerTeam.abbr} {isUp ? '▲' : '▼'} {def.name} ({act.remainingGames}g)
                                    </span>
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                );
                              })}
                              {defFx.map((act) => {
                                const def = POWER_EFFECT_MAP[act.effectId];
                                if (!def) return null;
                                const isUp = def.kind === 'POWER_UP';
                                return (
                                  <button
                                    key={`def-${act.effectId}`}
                                    type="button"
                                    onClick={() =>
                                      handleRemovePowerEffect(selectedDefenderTeam.id, act.effectId)
                                    }
                                    title="Click to remove"
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 cursor-pointer ${
                                      isUp
                                        ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                        : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                                    }`}
                                  >
                                    <span>
                                      {selectedDefenderTeam.abbr} {isUp ? '▲' : '▼'} {def.name} ({act.remainingGames}g)
                                    </span>
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Unclaimed Territory Power-Up / Power-Down Callout */}
                      {isSelectedUnclaimed && (() => {
                        const terrPowerId = campaign.territoryPowers?.[selectedGeo.id];
                        const terrPower = terrPowerId ? POWER_EFFECT_MAP[terrPowerId] : null;
                        if (!terrPower) return null;
                        const isUp = terrPower.kind === 'POWER_UP';
                        return (
                          <div
                            className={`rounded-lg border p-3 text-xs space-y-1 ${
                              isUp
                                ? 'bg-emerald-950/50 border-emerald-500/45 text-emerald-100'
                                : 'bg-rose-950/50 border-rose-500/45 text-rose-100'
                            }`}
                          >
                            <div
                              className={`font-bold flex items-center justify-between ${
                                isUp ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              <span>
                                {isUp ? '▲ Power-Up on This State' : '▼ Power-Down Trap on This State'}
                              </span>
                              <span className="font-mono-num">{terrPower.summary}</span>
                            </div>
                            <div className="font-semibold text-white">{terrPower.name}</div>
                            <p className="text-[11px] opacity-85 leading-snug">
                              Claiming {selectedGeo.name} immediately applies this {isUp ? 'boost' : 'penalty'} to{' '}
                              {playerTeam.name} for {terrPower.durationGames} games.
                            </p>
                          </div>
                        );
                      })()}

                      {/* Scouting Report */}
                      <div className="text-xs space-y-2 py-1">
                        <div className="flex justify-between text-slate-300">
                          <span className="text-slate-400">Opponent Ratings</span>
                          <span className="font-mono-num font-semibold text-white">
                            {selectedDefenderTeam.offense} OFF · {selectedDefenderTeam.defense} DEF
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span className="text-slate-400">2026 Key Stars</span>
                          <span className="font-semibold text-white">
                            {selectedDefenderTeam.stars.qb}, {selectedDefenderTeam.stars.wr}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span className="text-slate-400">Conquest Reward</span>
                          <span className="text-emerald-400 font-semibold">
                            {isSelectedUnclaimed
                              ? 'Free Land + 1 FA Signing'
                              : isSelectedCapital
                                ? 'State + AI Random Steal + 1 FA Signing'
                                : 'Territory + AI Random Steal + 1 FA Signing'}
                          </span>
                        </div>
                      </div>

                      {isSelectedAttackable ? (
                        isSelectedUnclaimed ? (
                          <div className="space-y-2.5 pt-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleClaimEmptyTerritory(selectedGeo.id, { openFreeAgency: true })
                              }
                              className="w-full py-3.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <UserPlus className="w-4 h-4" />
                              <span>Claim {selectedGeo.name} + Pick Free Agent</span>
                            </button>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={!topFreeAgent}
                                onClick={() =>
                                  handleClaimEmptyTerritory(selectedGeo.id, { autoSignTopFA: true })
                                }
                                className="py-2.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer truncate"
                              >
                                <Flag className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">Claim + Top FA</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleLaunchMatch}
                                className="py-2.5 px-3 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] text-slate-200 font-semibold text-xs border border-white/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Play Match</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2.5 pt-2">
                            <button
                              type="button"
                              onClick={handleLaunchMatch}
                              className="w-full py-3.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              <span>Play as {playerTeam.name}</span>
                            </button>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={handleQuickSim}
                                className="py-2.5 px-3 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] text-slate-200 font-semibold text-xs border border-white/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <FastForward className="w-3.5 h-3.5" />
                                <span>Quick Sim</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playClick();
                                  setRosterTeamId(selectedDefenderTeam.id);
                                  setSidebarTab('ROSTERS');
                                }}
                                className="py-2.5 px-3 rounded-lg bg-[#172338] hover:bg-[#1F2F4B] text-slate-200 font-semibold text-xs border border-white/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Users className="w-3.5 h-3.5" />
                                <span>Scout Roster</span>
                              </button>
                            </div>

                            {selectedOwnerTeam && (
                              <button
                                type="button"
                                onClick={() => handleSwitchActiveFranchise(selectedOwnerTeam.id)}
                                className="w-full py-2 px-3 rounded-lg bg-[#0B111B] hover:bg-[#162238] text-emerald-400 font-semibold text-xs border border-emerald-500/35 transition-colors cursor-pointer"
                              >
                                Switch Control to {selectedOwnerTeam.city} {selectedOwnerTeam.name}
                              </button>
                            )}
                          </div>
                        )
                      ) : selectedOwnerTeam ? (
                        <div className="space-y-2.5 pt-2">
                          <button
                            type="button"
                            onClick={() => handleSwitchActiveFranchise(selectedOwnerTeam.id)}
                            className="w-full py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Crosshair className="w-4 h-4" />
                            <span>
                              Control {selectedOwnerTeam.city} {selectedOwnerTeam.name}
                            </span>
                          </button>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            You control all 32 teams at once. Switch to {selectedOwnerTeam.name} to invade their bordering states or sign Free Agents for them.
                          </p>
                        </div>
                      ) : (
                        <div className="rounded-lg bg-[#0B111B] border border-white/10 p-3.5 text-xs text-slate-300 leading-relaxed">
                          <span className="font-semibold text-amber-400 block mb-1">
                            Unclaimed White State
                          </span>
                          Click any bordering NFL team on the map to take control of them and claim {selectedGeo.name} for free land + a Free Agency player.
                        </div>
                      )}
                    </>
                  ) : (
                    /* Player's Own Territory Info */
                    <div className="space-y-4">
                      <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-3.5 text-xs text-amber-100 leading-relaxed">
                        <span className="font-semibold">{selectedGeo.name}</span> flies the{' '}
                        <span className="font-semibold">{playerTeam.name}</span> banner. Click any dashed-border adjacent state on the map to expand your empire.
                      </div>

                      <div>
                        <div className="text-xs font-semibold text-slate-300 mb-2">
                          Bordering Expansion Targets ({attackableIds.length})
                        </div>
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                          {attackableIds.slice(0, 10).map((tid) => {
                            const tGeo = mapData.territories[tid];
                            const tOwnerId = campaign.ownership[tid];
                            const tOwner = tOwnerId ? effectiveTeamMap[tOwnerId] : null;
                            return (
                              <button
                                key={tid}
                                type="button"
                                onClick={() => handleSelectTerritory(tid)}
                                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0C1422] hover:bg-[#162238] border border-white/10 text-xs transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {tOwner ? (
                                    <TeamCrest team={tOwner} size={24} />
                                  ) : (
                                    <span className="w-6 h-6 rounded-full bg-[#F8FAFC] text-slate-900 font-display font-extrabold text-[10px] flex items-center justify-center shrink-0">
                                      {tGeo.stateCode}
                                    </span>
                                  )}
                                  <span className="font-medium text-white truncate">
                                    {tGeo.name}
                                  </span>
                                </div>
                                <span
                                  className={`font-mono-num flex items-center gap-1 shrink-0 ${
                                    tOwner ? 'text-amber-400' : 'text-emerald-400'
                                  }`}
                                >
                                  {tOwner ? `OVR ${tOwner.ovr}` : 'Free + FA'}{' '}
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-slate-400">
                  <Crosshair className="w-8 h-8 text-amber-400 mx-auto mb-2" />
                  Select any highlighted bordering state on the US map to inspect your opponent and launch a match.
                </div>
              )
            ) : sidebarTab === 'ROSTERS' ? (
              /* LIVE MADDEN 27 ROSTERS & RATINGS + EXPORT */
              <div className="space-y-3.5">
                <div className="pb-3 border-b border-white/10 flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white tracking-wide">
                      Madden 27 Rosters & Ratings
                    </h2>
                    <p className="text-xs text-slate-400">
                      Live 2026 rosters updated with Free Agency moves
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleDownloadCSV}
                      className="px-2.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                      title="Download all 32 NFL rosters and ratings as CSV"
                    >
                      <Download className="w-3 h-3" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJSON}
                      className="px-2.5 py-1.5 rounded-md bg-[#172338] hover:bg-[#1F2F4B] text-slate-200 font-semibold text-[11px] border border-white/10 flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                      title="Download all 32 NFL rosters and ratings as JSON"
                    >
                      <Download className="w-3 h-3" />
                      <span>JSON</span>
                    </button>
                  </div>
                </div>

                {/* Franchise Selector */}
                <div className="flex items-center gap-2.5">
                  <TeamCrest team={inspectedRosterTeam} size={34} />
                  <select
                    value={inspectedRosterTeam.id}
                    onChange={(e) => {
                      soundEngine.playClick();
                      setRosterTeamId(e.target.value);
                    }}
                    aria-label="Select NFL team roster"
                    className="flex-1 bg-[#0C1422] border border-white/15 rounded-lg px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-amber-400"
                  >
                    {[...effectiveTeams]
                      .sort((a, b) => b.ovr - a.ovr)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.city} {t.name} — {t.roster.length === 0 ? 'In Free Agency' : `${t.ovr} OVR`}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Team Rating Strip */}
                <div className="grid grid-cols-4 gap-2 bg-[#0B111B] border border-white/10 rounded-lg py-2 px-2 text-center font-mono-num">
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">OVR</div>
                    <div className="text-base font-bold text-amber-400">{inspectedRosterTeam.ovr}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">OFF</div>
                    <div className="text-base font-bold text-white">{inspectedRosterTeam.offense}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">DEF</div>
                    <div className="text-base font-bold text-white">{inspectedRosterTeam.defense}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">SPD</div>
                    <div className="text-base font-bold text-sky-400">{inspectedRosterTeam.speed}</div>
                  </div>
                </div>

                {/* Player Ratings Table or Dissolved State */}
                {inspectedRosterTeam.roster.length === 0 ? (
                  <div className="rounded-lg bg-[#0B111B] border border-white/10 p-5 text-center space-y-2.5">
                    <div className="font-display text-lg font-bold text-white">
                      Whole Roster Dispersed to Free Agency
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      The {inspectedRosterTeam.city} {inspectedRosterTeam.name} lost and their entire squad moved into the NFL Free Agency pool.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setFaSourceFilter(inspectedRosterTeam.id);
                        setFaSearch('');
                        setSidebarTab('FREE_AGENCY');
                      }}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                    >
                      View Former {inspectedRosterTeam.name} in Free Agency
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
                    <div className="grid grid-cols-12 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                      <span className="col-span-2">POS</span>
                      <span className="col-span-5">PLAYER</span>
                      <span className="col-span-2 text-right">OVR</span>
                      <span className="col-span-1 text-right">SPD</span>
                      <span className="col-span-2 text-right">CUT</span>
                    </div>
                    {inspectedRosterTeam.roster.map((p) => {
                      const is99 = p.ovr >= 99;
                      const isElite = p.ovr >= 90;
                      return (
                        <div
                          key={`${inspectedRosterTeam.id}-${p.name}`}
                          className={`grid grid-cols-12 items-center px-2.5 py-2 rounded-lg border text-xs ${
                            is99
                              ? 'bg-amber-500/12 border-amber-400/50'
                              : 'bg-[#0C1422] border-white/8'
                          }`}
                        >
                          <span className="col-span-2 font-mono-num text-[11px] text-slate-400 font-semibold">
                            {p.position}
                          </span>
                          <div className="col-span-5 min-w-0 pr-1">
                            <div className="font-semibold text-white truncate">
                              <span className="text-slate-500 font-mono-num mr-1">#{p.jersey}</span>
                              {p.name}
                            </div>
                          </div>
                          <span
                            className={`col-span-2 text-right font-mono-num font-bold ${
                              is99
                                ? 'text-amber-300'
                                : isElite
                                  ? 'text-emerald-400'
                                  : 'text-white'
                            }`}
                          >
                            {p.ovr}
                          </span>
                          <span className="col-span-1 text-right font-mono-num text-slate-300">
                            {p.spd}
                          </span>
                          <div className="col-span-2 flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleReleasePlayer(inspectedRosterTeam.id, p.name)}
                              title={`Release ${p.name} to Free Agency`}
                              className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : sidebarTab === 'FREE_AGENCY' ? (
              /* CURRENT NFL FREE AGENCY + DEFEATED TEAMS DISPERSAL POOL */
              <div className="space-y-3">
                <div className="pb-3 border-b border-white/10">
                  <h2 className="font-display text-2xl font-bold text-white tracking-wide">
                    NFL Free Agency
                  </h2>
                  <p className="text-xs text-slate-400 font-mono-num">
                    {freeAgents.length} available · {defeatedFreeAgentsCount} from defeated teams
                  </p>
                </div>

                {/* Free Agency Signing Eligibility Banner (1 Player per Win or Expansion) */}
                {availableSigningPicks > 0 ? (
                  <div className="rounded-lg bg-emerald-950/45 border border-emerald-500/40 p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-emerald-300">
                        {availableSigningPicks}{' '}
                        {availableSigningPicks === 1 ? 'Signing Pick' : 'Signing Picks'} Unlocked
                      </div>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        Sign 1 player below to {faTargetTeam.name} (earned from a win or territory expansion).
                      </p>
                    </div>
                    {topFreeAgent && (
                      <button
                        type="button"
                        onClick={() => handleSignFreeAgent(topFreeAgent.name, faTargetTeam.id)}
                        className="px-2.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        Sign Top FA
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg bg-[#0C1422] border border-white/12 p-3 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-200">
                        0 Signing Picks Available
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        Win a game or expand into an unclaimed territory to unlock 1 Free Agency signing.
                      </p>
                    </div>
                  </div>
                )}

                {faNotice && (
                  <div className="rounded-lg bg-[#0C1422] border border-amber-400/35 px-3 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                    <span className="leading-snug">{faNotice}</span>
                    <button
                      type="button"
                      onClick={() => setFaNotice(null)}
                      className="text-slate-400 hover:text-white text-[10px] font-semibold shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Target Franchise Selector */}
                <div className="flex items-center gap-2">
                  <TeamCrest team={faTargetTeam} size={28} />
                  <select
                    value={faTargetTeam.id}
                    onChange={(e) => {
                      soundEngine.playClick();
                      setFaTargetTeamId(e.target.value);
                    }}
                    aria-label="Sign free agents to franchise"
                    className="flex-1 bg-[#0C1422] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-amber-400"
                  >
                    {effectiveTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        Sign to: {t.city} {t.name} ({t.ovr} OVR)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Search + Source Filter */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={faSearch}
                      onChange={(e) => setFaSearch(e.target.value)}
                      placeholder="Search player, position, or former team..."
                      className="w-full bg-[#0C1422] border border-white/15 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B111B] border border-white/10 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setFaSourceFilter('ALL');
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        faSourceFilter === 'ALL'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      All ({freeAgents.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setFaSourceFilter('NFL_FA');
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        faSourceFilter === 'NFL_FA'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      NFL FA ({nflFreeAgentsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setFaSourceFilter('DEFEATED');
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        faSourceFilter === 'DEFEATED'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Defeated ({defeatedFreeAgentsCount})
                    </button>
                  </div>

                  {/* Quick Filter Chips for Each Defeated Team in Free Agency */}
                  {defeatedTeamsInFA.length > 0 && (
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {defeatedTeamsInFA.map(({ teamId, team, count }) => (
                        <button
                          key={teamId}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setFaSourceFilter(faSourceFilter === teamId ? 'ALL' : teamId);
                          }}
                          className={`px-2 py-1 rounded text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                            faSourceFilter === teamId
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-[#0C1422] text-amber-300 border-amber-400/35 hover:border-amber-400'
                          }`}
                        >
                          {team.abbr} ({count})
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Position Filter Strip */}
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    {FA_POSITIONS.map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setFaPosFilter(pos);
                        }}
                        className={`px-2 py-1 rounded text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          faPosFilter === pos
                            ? 'bg-slate-200 text-slate-950'
                            : 'bg-[#0C1422] text-slate-400 hover:text-white border border-white/10'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Free Agent List */}
                <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                  {filteredFreeAgents.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      {faSourceFilter === 'DEFEATED' && defeatedFreeAgentsCount === 0
                        ? 'No teams have been defeated yet. Win a game or run a week to send losing rosters into Free Agency.'
                        : 'No free agents match your current filter.'}
                    </div>
                  ) : (
                    filteredFreeAgents.map((p) => {
                      const is99 = p.ovr >= 99;
                      const isElite = p.ovr >= 90;
                      return (
                        <div
                          key={`${p.name}-${p.position}-${p.jersey}`}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                            is99
                              ? 'bg-amber-500/12 border-amber-400/50'
                              : 'bg-[#0C1422] border-white/8'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-white truncate">
                              <span className="font-mono-num text-amber-400 mr-1.5">
                                {p.position}
                              </span>
                              <span>{p.name}</span>
                            </div>
                            <div className="text-[11px] font-mono-num text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span
                                className={
                                  is99
                                    ? 'text-amber-300 font-bold'
                                    : isElite
                                      ? 'text-emerald-400 font-bold'
                                      : 'text-slate-200 font-semibold'
                                }
                              >
                                {p.ovr} OVR
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{p.spd} SPD</span>
                              <span aria-hidden="true">·</span>
                              <span className={p.formerTeamId ? 'text-amber-300' : 'text-slate-500'}>
                                {p.formerTeamId ? `Former ${p.formerTeamId}` : 'NFL FA'}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={availableSigningPicks <= 0}
                            onClick={() => handleSignFreeAgent(p.name, faTargetTeam.id)}
                            title={
                              availableSigningPicks > 0
                                ? `Sign ${p.name} to ${faTargetTeam.name} (uses 1 signing pick)`
                                : 'Win a game or expand into a territory to unlock 1 signing'
                            }
                            className={`px-2.5 py-1.5 rounded-md font-bold text-[11px] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                              availableSigningPicks > 0
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                                : 'bg-slate-800/90 text-slate-500 border border-white/10 cursor-not-allowed'
                            }`}
                          >
                            {availableSigningPicks <= 0 && <Lock className="w-3 h-3" />}
                            <span>{availableSigningPicks > 0 ? 'Sign' : 'Locked'}</span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : sidebarTab === 'STANDINGS' ? (
              /* SURVIVING EMPIRES LEADERBOARD — CLICK ANY TEAM TO CONTROL */
              <div className="space-y-3">
                <div className="pb-3 border-b border-white/10 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white tracking-wide">
                      All {standings.length} Active Empires
                    </h2>
                    <p className="text-xs text-slate-400">
                      Click any franchise below to take control immediately
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSimRandomClash}
                    className="px-2.5 py-1.5 rounded-md bg-[#172338] hover:bg-[#1F2F4B] text-amber-300 border border-amber-400/35 font-semibold text-[11px] whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition-colors"
                    title="Simulate 1 random border clash between bordering teams"
                  >
                    <FastForward className="w-3 h-3" />
                    <span>Sim Clash</span>
                  </button>
                </div>

                <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
                  {standings.map((row, idx) => {
                    const team = effectiveTeamMap[row.teamId] ?? NFL_TEAM_MAP[row.teamId];
                    const isPlayer = row.teamId === campaign.playerTeamId;
                    const rec = campaign.teamRecords?.[row.teamId];
                    const pct = ((row.counties / totalUSCounties) * 100).toFixed(1);
                    return (
                      <button
                        key={row.teamId}
                        type="button"
                        onClick={() => handleSwitchActiveFranchise(row.teamId)}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg border text-xs text-left transition-colors cursor-pointer ${
                          isPlayer
                            ? 'bg-amber-500/12 border-amber-400/50'
                            : 'bg-[#0C1422] hover:bg-[#162238] border-white/8 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono-num text-slate-500 w-4 text-right">
                            {idx + 1}
                          </span>
                          <TeamCrest team={team} size={26} />
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {team.city} {team.name}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-num">
                              {team.ovr} OVR{rec ? ` · ${rec.wins}-${rec.losses}` : ''} · {pct}% US
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div className="font-bold text-amber-400">{row.territories}</div>
                          <div className="text-[10px] text-slate-500">
                            {isPlayer ? 'active' : 'control'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* CAMPAIGN CHRONICLE LOG */
              <div className="space-y-3">
                <div className="pb-3 border-b border-white/10">
                  <h2 className="font-display text-2xl font-bold text-white tracking-wide">
                    Campaign Chronicle
                  </h2>
                  <p className="text-xs text-slate-400">
                    Conquests, Free Agency signings, and rival border wars.
                  </p>
                </div>

                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                  {campaign.log.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-lg bg-[#0C1422] border border-white/8 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span
                          className={`font-semibold ${
                            entry.type === 'PLAYER_WIN' || entry.type === 'ANNEX'
                              ? 'text-emerald-400'
                              : entry.type === 'PLAYER_LOSS'
                                ? 'text-rose-400'
                                : entry.type === 'FREE_AGENCY' || entry.type === 'UPGRADE'
                                  ? 'text-amber-400'
                                  : 'text-sky-300'
                          }`}
                        >
                          {entry.headline}
                        </span>
                        <span className="font-mono-num text-[10px] text-slate-500 shrink-0">
                          WK {entry.week}
                        </span>
                      </div>
                      <p className="text-slate-400 leading-snug">{entry.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>

      {/* Imperialism Spinner Modal (Border Targets + 32-Team Wheel) */}
      {spinnerMode && (
        <ImperialismSpinner
          initialMode={spinnerMode}
          mapData={mapData}
          ownership={campaign.ownership}
          playerTeamId={campaign.playerTeamId}
          attackableIds={attackableIds}
          eliminatedTeams={campaign.eliminatedTeams ?? []}
          teamsMap={effectiveTeamMap}
          territoryPowers={campaign.territoryPowers ?? {}}
          topFreeAgent={topFreeAgent}
          onClose={() => setSpinnerMode(null)}
          onSelectTarget={(tid) => {
            setSelectedTerritoryId(tid);
            setSidebarTab('COMMAND');
          }}
          onClaimEmptyTerritory={(tid) => {
            handleClaimEmptyTerritory(tid);
          }}
          onOpenFreeAgency={() => {
            setFaTargetTeamId(campaign.playerTeamId);
            setSidebarTab('FREE_AGENCY');
          }}
          onAutoSignTopFreeAgent={() => {
            if (!topFreeAgent) return null;
            return handleSignFreeAgent(topFreeAgent.name, campaign.playerTeamId);
          }}
          onPlayTarget={handleLaunchMatchFor}
          onSimTarget={handleQuickSimFor}
          onSwitchFranchise={handleSwitchActiveFranchise}
          onResetWheel={handleResetWheel}
          onLocateOnMap={(teamId) => {
            const ownedTerrId =
              Object.entries(campaign.ownership).find(([, owner]) => owner === teamId)?.[0] ??
              teamId;
            setSelectedTerritoryId(ownedTerrId);
            setRosterTeamId(teamId);
            setSidebarTab('COMMAND');
          }}
        />
      )}

      {/* Restart Game Confirmation Modal */}
      {showRestartConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restart-game-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111A2B] border border-white/15 shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <BrandLogo size={42} rounded="xl" className="border-amber-400/40 shadow-md" />
                <div>
                  <h2
                    id="restart-game-title"
                    className="font-display text-2xl font-extrabold text-white tracking-wide"
                  >
                    Restart Game?
                  </h2>
                  <p className="text-xs text-slate-400">Reset rosters, Free Agency, and the US map</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowRestartConfirm(false);
                }}
                aria-label="Close restart dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              This will put every player back on their original NFL team, restore the default Free Agency pool, clear active Power-Ups and records, and reset all 50 states to Week 1.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowRestartConfirm(false);
                }}
                className="px-4 py-2.5 rounded-lg bg-[#1A263D] hover:bg-[#233250] text-slate-200 text-xs font-semibold border border-white/10 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRestartGame}
                className="px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart & Reset Rosters</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Campaign Victory / Defeat Modal */}
      {(phase === 'VICTORY' || phase === 'DEFEAT') && (
        <VictoryModal
          campaign={campaign}
          playerTeam={playerTeam}
          isVictory={phase === 'VICTORY'}
          onStartNew={() => {
            clearSavedCampaign();
            setSavedCampaign(null);
            setCampaign(null);
            setPhase('TITLE_MENU');
          }}
        />
      )}

      {/* Native Android / Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0E1624]/95 backdrop-blur-md border-t border-white/15 safe-bottom"
      >
        <div className="grid grid-cols-5 h-16">
          {(
            [
              { id: 'COMMAND', label: 'War Room', Icon: Swords },
              { id: 'ROSTERS', label: 'Rosters', Icon: Users },
              { id: 'FREE_AGENCY', label: 'Free Agency', Icon: UserPlus },
              { id: 'STANDINGS', label: 'Empires', Icon: Trophy },
              { id: 'FEED', label: 'Log', Icon: ScrollText },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = sidebarTab === id;
            const showPickBadge = id === 'FREE_AGENCY' && availableSigningPicks > 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSidebarTab(id);
                }}
                className={`relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-amber-400'
                    : showPickBadge
                      ? 'text-emerald-400'
                      : 'text-slate-400 active:text-white'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-amber-400" />
                )}
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {showPickBadge && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 font-mono-num text-[9px] font-extrabold flex items-center justify-center">
                      {availableSigningPicks}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-full px-1">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
