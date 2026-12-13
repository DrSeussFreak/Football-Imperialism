import { INITIAL_FREE_AGENTS } from '../data/freeAgents';
import { NFL_TEAMS, NFL_TEAM_MAP } from '../data/nflTeams';
import {
  computePowerDeltas,
  POWER_DOWNS,
  POWER_EFFECT_MAP,
  POWER_UPS,
} from '../data/powerEffects';
import {
  ActivePowerEffect,
  CampaignLogEntry,
  CampaignState,
  Difficulty,
  EmpireUpgrades,
  MatchResult,
  NFLTeam,
  QuarterLength,
  RosterPlayer,
  USMapData,
} from '../types/game';

const STORAGE_KEY = 'football_imperialism_campaign_v5';

export function buildDefaultTeamRosters(): Record<string, RosterPlayer[]> {
  const rosters: Record<string, RosterPlayer[]> = {};
  for (const team of NFL_TEAMS) {
    rosters[team.id] = team.roster.map((p) => ({ ...p }));
  }
  return rosters;
}

const OFFENSE_POSITIONS = new Set<RosterPlayer['position']>(['QB', 'RB', 'WR', 'TE', 'OL']);
const DEFENSE_POSITIONS = new Set<RosterPlayer['position']>(['EDGE', 'DT', 'LB', 'CB', 'S']);

function avg(nums: number[], fallback: number): number {
  if (nums.length === 0) return fallback;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/**
 * Computes live NFLTeam objects whose OVR / OFF / DEF / SPD / stars dynamically reflect
 * any Free Agency signings or releases while keeping untouched teams at their exact Madden 27 ratings.
 */
export function buildEffectiveTeamMap(
  teamRosters?: Record<string, RosterPlayer[]>,
  teamPowerEffects?: Record<string, ActivePowerEffect[]>
): Record<string, NFLTeam> {
  const result: Record<string, NFLTeam> = {};
  const clampRating = (val: number) => Math.max(55, Math.min(99, Math.round(val)));

  for (const base of NFL_TEAMS) {
    const customRoster = teamRosters?.[base.id];
    const deltas = computePowerDeltas(teamPowerEffects?.[base.id]);

    if (!customRoster) {
      result[base.id] =
        deltas.offDelta === 0 && deltas.defDelta === 0 && deltas.spdDelta === 0
          ? base
          : {
              ...base,
              offense: clampRating(base.offense + deltas.offDelta),
              defense: clampRating(base.defense + deltas.defDelta),
              speed: clampRating(base.speed + deltas.spdDelta),
              ovr: clampRating(base.ovr + deltas.ovrDelta),
            };
      continue;
    }

    if (customRoster.length === 0) {
      result[base.id] = {
        ...base,
        offense: clampRating(68 + deltas.offDelta),
        defense: clampRating(68 + deltas.defDelta),
        speed: clampRating(78 + deltas.spdDelta),
        ovr: clampRating(68 + deltas.ovrDelta),
        roster: [],
        stars: {
          qb: 'Free Agency',
          rb: 'Dissolved',
          wr: 'Dissolved',
          def: 'Dissolved',
        },
      };
      continue;
    }

    const baseOffPlayers = base.roster.filter((p) => OFFENSE_POSITIONS.has(p.position));
    const baseDefPlayers = base.roster.filter((p) => DEFENSE_POSITIONS.has(p.position));

    const baseOffAvg = avg(
      baseOffPlayers.map((p) => p.ovr),
      base.offense
    );
    const liveOffTop = customRoster
      .filter((p) => OFFENSE_POSITIONS.has(p.position))
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, Math.max(1, baseOffPlayers.length));
    const liveOffAvg = avg(
      liveOffTop.map((p) => p.ovr),
      72
    );

    const baseDefAvg = avg(
      baseDefPlayers.map((p) => p.ovr),
      base.defense
    );
    const liveDefTop = customRoster
      .filter((p) => DEFENSE_POSITIONS.has(p.position))
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, Math.max(1, baseDefPlayers.length));
    const liveDefAvg = avg(
      liveDefTop.map((p) => p.ovr),
      72
    );

    const baseSpdAvg = avg(base.roster.map((p) => p.spd), base.speed);
    const liveCoreForSpeed = [...customRoster]
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, Math.max(1, base.roster.length));
    const liveSpdAvg = avg(
      liveCoreForSpeed.map((p) => p.spd),
      baseSpdAvg
    );

    const offense = clampRating(base.offense + (liveOffAvg - baseOffAvg) + deltas.offDelta);
    const defense = clampRating(base.defense + (liveDefAvg - baseDefAvg) + deltas.defDelta);
    const speed = clampRating(base.speed + (liveSpdAvg - baseSpdAvg) + deltas.spdDelta);
    const ovr = clampRating(
      base.ovr + ((liveOffAvg - baseOffAvg) + (liveDefAvg - baseDefAvg)) * 0.5 + deltas.ovrDelta
    );

    const topAt = (positions: RosterPlayer['position'][], fallback: string) => {
      const candidates = customRoster
        .filter((p) => positions.includes(p.position))
        .sort((a, b) => b.ovr - a.ovr);
      return candidates[0]?.name ?? fallback;
    };

    result[base.id] = {
      ...base,
      offense,
      defense,
      speed,
      ovr,
      roster: customRoster,
      stars: {
        qb: topAt(['QB'], base.stars.qb),
        rb: topAt(['RB'], base.stars.rb),
        wr: topAt(['WR', 'TE'], base.stars.wr),
        def: topAt(['EDGE', 'DT', 'LB', 'CB', 'S'], base.stars.def),
      },
    };
  }

  return result;
}

export function applyPowerEffectToTeam(
  teamId: string,
  effectId: string,
  teamPowerEffects: Record<string, ActivePowerEffect[]>
): Record<string, ActivePowerEffect[]> {
  const def = POWER_EFFECT_MAP[effectId];
  if (!def) return teamPowerEffects;

  const existing = (teamPowerEffects[teamId] ?? []).filter((e) => e.effectId !== effectId);
  const nextList = [{ effectId, remainingGames: def.durationGames }, ...existing].slice(0, 3);
  return {
    ...teamPowerEffects,
    [teamId]: nextList,
  };
}

export function removePowerEffectFromTeam(
  teamId: string,
  effectId: string,
  teamPowerEffects: Record<string, ActivePowerEffect[]>
): Record<string, ActivePowerEffect[]> {
  const existing = teamPowerEffects[teamId] ?? [];
  const nextList = existing.filter((e) => e.effectId !== effectId);
  return {
    ...teamPowerEffects,
    [teamId]: nextList,
  };
}

export function decrementPowerEffectsForTeams(
  teamIds: string[],
  teamPowerEffects: Record<string, ActivePowerEffect[]>
): Record<string, ActivePowerEffect[]> {
  let changed = false;
  const next = { ...teamPowerEffects };
  for (const tid of teamIds) {
    const list = next[tid];
    if (!list || list.length === 0) continue;
    changed = true;
    next[tid] = list
      .map((e) => ({ ...e, remainingGames: e.remainingGames - 1 }))
      .filter((e) => e.remainingGames > 0);
  }
  return changed ? next : teamPowerEffects;
}

const SMALL_UNCLAIMED_IDS = new Set(['ST_RI', 'ST_DE', 'ST_CT', 'ST_NH', 'ST_VT', 'ST_HI']);
const INITIAL_POWER_UP_COUNT = 5;
const INITIAL_POWER_DOWN_COUNT = 2;

function shuffleCopy<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Randomly selects 5 Power-Ups and 2 Power-Downs from the full pool and places them
 * on randomized unclaimed white US states, actively avoiding the previous game's
 * territory layout so every restart or new game feels completely fresh.
 */
export function buildInitialTerritoryPowers(
  ownership: Record<string, string | null>,
  mapData: USMapData,
  previousTerritoryPowers?: Record<string, string>
): Record<string, string> {
  const totalNeeded = INITIAL_POWER_UP_COUNT + INITIAL_POWER_DOWN_COUNT;
  const unclaimed = mapData.territoryList.filter((t) => ownership[t.id] === null);
  const preferred = unclaimed.filter((t) => !SMALL_UNCLAIMED_IDS.has(t.id));
  const candidatePool = preferred.length >= totalNeeded ? preferred : unclaimed;

  const prevKeys = new Set(Object.keys(previousTerritoryPowers ?? {}));
  const freshStates = shuffleCopy(candidatePool.filter((t) => !prevKeys.has(t.id)));
  const recycledStates = shuffleCopy(candidatePool.filter((t) => prevKeys.has(t.id)));
  const orderedStates = [...freshStates, ...recycledStates];

  const chosenUps = shuffleCopy(POWER_UPS).slice(0, INITIAL_POWER_UP_COUNT);
  const chosenDowns = shuffleCopy(POWER_DOWNS).slice(0, INITIAL_POWER_DOWN_COUNT);
  const effects = shuffleCopy([...chosenUps, ...chosenDowns]);

  const assigned: Record<string, string> = {};
  const count = Math.min(orderedStates.length, effects.length);
  for (let i = 0; i < count; i++) {
    assigned[orderedStates[i].id] = effects[i].id;
  }
  return assigned;
}

const POSITION_ORDER: Record<RosterPlayer['position'], number> = {
  QB: 0,
  RB: 1,
  WR: 2,
  TE: 3,
  OL: 4,
  EDGE: 5,
  DT: 6,
  LB: 7,
  CB: 8,
  S: 9,
};

function sortRosterByPosition(roster: RosterPlayer[]): RosterPlayer[] {
  return [...roster].sort((a, b) => {
    const posDiff = POSITION_ORDER[a.position] - POSITION_ORDER[b.position];
    if (posDiff !== 0) return posDiff;
    return b.ovr - a.ovr;
  });
}

/**
 * Adds a player onto any NFL team's roster without removing or replacing any existing player.
 */
function insertPlayerIntoTeamRoster(
  teamId: string,
  incomingPlayer: RosterPlayer,
  teamRosters: Record<string, RosterPlayer[]>,
  freeAgents: RosterPlayer[]
): {
  nextTeamRosters: Record<string, RosterPlayer[]>;
  nextFreeAgents: RosterPlayer[];
  addedPlayer: RosterPlayer;
  replacedPlayer: RosterPlayer | null;
} {
  const currentRoster = [...(teamRosters[teamId] ?? NFL_TEAM_MAP[teamId].roster)];
  const { formerTeamId: _prevTeam, ...cleanAdded } = incomingPlayer;

  const alreadyOnRoster = currentRoster.some(
    (p) => p.name.toLowerCase() === cleanAdded.name.toLowerCase()
  );
  if (!alreadyOnRoster) {
    currentRoster.push(cleanAdded);
  }

  const nextFreeAgents = [...freeAgents].sort((a, b) => b.ovr - a.ovr || b.spd - a.spd);

  return {
    nextTeamRosters: {
      ...teamRosters,
      [teamId]: sortRosterByPosition(currentRoster),
    },
    nextFreeAgents,
    addedPlayer: cleanAdded,
    replacedPlayer: null,
  };
}

/**
 * Signs a free agent onto any NFL team. If that position slot is full, moves the lowest-rated
 * player at that position (or position group) into the Free Agency pool.
 */
export function signFreeAgentToTeam(
  teamId: string,
  playerName: string,
  teamRosters: Record<string, RosterPlayer[]>,
  freeAgents: RosterPlayer[]
): {
  nextTeamRosters: Record<string, RosterPlayer[]>;
  nextFreeAgents: RosterPlayer[];
  signedPlayer: RosterPlayer | null;
  replacedPlayer: RosterPlayer | null;
} {
  const faIdx = freeAgents.findIndex((p) => p.name === playerName);
  if (faIdx === -1) {
    return {
      nextTeamRosters: teamRosters,
      nextFreeAgents: freeAgents,
      signedPlayer: null,
      replacedPlayer: null,
    };
  }

  const signedPlayer = freeAgents[faIdx];
  const remainingFreeAgents = freeAgents.filter((_, idx) => idx !== faIdx);
  const res = insertPlayerIntoTeamRoster(teamId, signedPlayer, teamRosters, remainingFreeAgents);

  return {
    nextTeamRosters: res.nextTeamRosters,
    nextFreeAgents: res.nextFreeAgents,
    signedPlayer: res.addedPlayer,
    replacedPlayer: res.replacedPlayer,
  };
}

/**
 * Automatically signs the #1 highest-rated (OVR, then SPD) player in Free Agency onto a team.
 * Used when an AI-controlled team (not controlled by the player) wins a game.
 */
export function signBestFreeAgentToTeam(
  teamId: string,
  teamRosters: Record<string, RosterPlayer[]>,
  freeAgents: RosterPlayer[]
): {
  nextTeamRosters: Record<string, RosterPlayer[]>;
  nextFreeAgents: RosterPlayer[];
  signedPlayer: RosterPlayer | null;
} {
  if (!teamId || freeAgents.length === 0) {
    return {
      nextTeamRosters: teamRosters,
      nextFreeAgents: freeAgents,
      signedPlayer: null,
    };
  }

  let bestIdx = 0;
  for (let i = 1; i < freeAgents.length; i++) {
    const cand = freeAgents[i];
    const best = freeAgents[bestIdx];
    if (cand.ovr > best.ovr || (cand.ovr === best.ovr && cand.spd > best.spd)) {
      bestIdx = i;
    }
  }

  const bestFA = freeAgents[bestIdx];
  const res = signFreeAgentToTeam(teamId, bestFA.name, teamRosters, freeAgents);
  return {
    nextTeamRosters: res.nextTeamRosters,
    nextFreeAgents: res.nextFreeAgents,
    signedPlayer: res.signedPlayer,
  };
}

/**
 * AI spoils picker: randomly chooses 1 player from the losing team's roster
 * (or their dispersed pool if already empty) and puts them directly onto the winning team.
 */
export function transferRandomPlayerFromLoserToWinner(
  winnerId: string,
  loserId: string,
  teamRosters: Record<string, RosterPlayer[]>,
  freeAgents: RosterPlayer[]
): {
  nextTeamRosters: Record<string, RosterPlayer[]>;
  nextFreeAgents: RosterPlayer[];
  transferredPlayer: RosterPlayer | null;
  replacedPlayer: RosterPlayer | null;
} {
  if (!winnerId || !loserId || winnerId === loserId) {
    return {
      nextTeamRosters: teamRosters,
      nextFreeAgents: freeAgents,
      transferredPlayer: null,
      replacedPlayer: null,
    };
  }

  const loserRoster = [...(teamRosters[loserId] ?? [])];
  if (loserRoster.length > 0) {
    const pickIdx = Math.floor(Math.random() * loserRoster.length);
    const [picked] = loserRoster.splice(pickIdx, 1);
    const rostersAfterPick = {
      ...teamRosters,
      [loserId]: loserRoster,
    };
    const res = insertPlayerIntoTeamRoster(winnerId, picked, rostersAfterPick, freeAgents);
    return {
      nextTeamRosters: res.nextTeamRosters,
      nextFreeAgents: res.nextFreeAgents,
      transferredPlayer: res.addedPlayer,
      replacedPlayer: res.replacedPlayer,
    };
  }

  // Fallback if loser's roster was already dispersed into Free Agency earlier
  const formerPool = freeAgents.filter((p) => p.formerTeamId === loserId);
  if (formerPool.length > 0) {
    const picked = formerPool[Math.floor(Math.random() * formerPool.length)];
    const res = signFreeAgentToTeam(winnerId, picked.name, teamRosters, freeAgents);
    return {
      nextTeamRosters: res.nextTeamRosters,
      nextFreeAgents: res.nextFreeAgents,
      transferredPlayer: res.signedPlayer,
      replacedPlayer: res.replacedPlayer,
    };
  }

  return {
    nextTeamRosters: teamRosters,
    nextFreeAgents: freeAgents,
    transferredPlayer: null,
    replacedPlayer: null,
  };
}

/**
 * Disperses an entire losing team's active roster straight into the Free Agency pool.
 */
export function disperseTeamToFreeAgency(
  teamId: string,
  teamRosters: Record<string, RosterPlayer[]>,
  freeAgents: RosterPlayer[]
): {
  nextTeamRosters: Record<string, RosterPlayer[]>;
  nextFreeAgents: RosterPlayer[];
  dispersedPlayers: RosterPlayer[];
} {
  const currentRoster = teamRosters[teamId] ?? [];
  if (currentRoster.length === 0) {
    return {
      nextTeamRosters: teamRosters,
      nextFreeAgents: freeAgents,
      dispersedPlayers: [],
    };
  }

  const existingNames = new Set(freeAgents.map((p) => p.name.toLowerCase()));
  const dispersedPlayers: RosterPlayer[] = currentRoster.map((p) => ({
    ...p,
    formerTeamId: teamId,
  }));

  const mergedFreeAgents = [...freeAgents];
  for (const player of dispersedPlayers) {
    const key = player.name.toLowerCase();
    if (!existingNames.has(key)) {
      existingNames.add(key);
      mergedFreeAgents.push(player);
    }
  }
  mergedFreeAgents.sort((a, b) => b.ovr - a.ovr || b.spd - a.spd);

  return {
    nextTeamRosters: {
      ...teamRosters,
      [teamId]: [],
    },
    nextFreeAgents: mergedFreeAgents,
    dispersedPlayers,
  };
}

/**
 * Releases a player from a team's roster into the Free Agency pool.
 */
export function releasePlayerToFreeAgency(
  teamId: string,
  playerName: string,
  teamRosters: Record<string, RosterPlayer[]>,
  freeAgents: RosterPlayer[]
): {
  nextTeamRosters: Record<string, RosterPlayer[]>;
  nextFreeAgents: RosterPlayer[];
  releasedPlayer: RosterPlayer | null;
} {
  const currentRoster = [...(teamRosters[teamId] ?? NFL_TEAM_MAP[teamId].roster)];
  const idx = currentRoster.findIndex((p) => p.name === playerName);
  if (idx === -1) {
    return { nextTeamRosters: teamRosters, nextFreeAgents: freeAgents, releasedPlayer: null };
  }
  const [releasedPlayer] = currentRoster.splice(idx, 1);
  const nextFreeAgents = [...freeAgents, { ...releasedPlayer, formerTeamId: teamId }].sort(
    (a, b) => b.ovr - a.ovr || b.spd - a.spd
  );

  return {
    nextTeamRosters: {
      ...teamRosters,
      [teamId]: currentRoster,
    },
    nextFreeAgents,
    releasedPlayer,
  };
}

export function createInitialCampaign(
  playerTeamId: string,
  difficulty: Difficulty,
  quarterLength: QuarterLength,
  mapData: USMapData,
  previousTerritoryPowers?: Record<string, string>
): CampaignState {
  const ownership: Record<string, string | null> = {};
  for (const terr of mapData.territoryList) {
    ownership[terr.id] = terr.homeTeamId; // null for non-NFL neutral states
  }

  const team = NFL_TEAM_MAP[playerTeamId];
  const territoryPowers = buildInitialTerritoryPowers(ownership, mapData, previousTerritoryPowers);
  return {
    playerTeamId,
    controlAllTeams: true,
    teamRecords: {},
    teamPowerEffects: {},
    territoryPowers,
    difficulty,
    quarterLength,
    week: 1,
    wins: 0,
    losses: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    warChest: 100,
    upgrades: {
      offenseBoost: 0,
      defenseBoost: 0,
      speedBoost: 0,
    },
    ownership,
    eliminatedTeams: [],
    teamRosters: buildDefaultTeamRosters(),
    freeAgents: INITIAL_FREE_AGENTS.map((p) => ({ ...p })).sort((a, b) => b.ovr - a.ovr || b.spd - a.spd),
    pendingFreeAgentPicks: 0,
    pendingBonusAnnexations: 0,
    lastMatchSummary: null,
    log: [
      {
        id: `init-${Date.now()}`,
        week: 1,
        type: 'ANNEX',
        headline: `5 Randomized Power-Ups & 2 Power-Downs placed on unclaimed states`,
        detail: `Starting with ${team.city} ${team.name} (control all 32 teams anytime). Claim marked white states to trigger randomized Power-Ups or dodge Power-Down traps!`,
      },
    ],
  };
}

export function loadSavedCampaign(mapData: USMapData): CampaignState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignState;
    if (!parsed || !parsed.playerTeamId || !parsed.ownership) return null;
    // Verify saved ownership matches current state-based territory keys
    if (Object.keys(parsed.ownership).length !== mapData.territoryList.length) return null;
    return {
      ...parsed,
      controlAllTeams: typeof parsed.controlAllTeams === 'boolean' ? parsed.controlAllTeams : true,
      teamRecords:
        parsed.teamRecords && typeof parsed.teamRecords === 'object' ? parsed.teamRecords : {},
      teamPowerEffects:
        parsed.teamPowerEffects && typeof parsed.teamPowerEffects === 'object'
          ? parsed.teamPowerEffects
          : {},
      territoryPowers:
        parsed.territoryPowers && typeof parsed.territoryPowers === 'object'
          ? parsed.territoryPowers
          : buildInitialTerritoryPowers(parsed.ownership, mapData),
      eliminatedTeams: Array.isArray(parsed.eliminatedTeams) ? parsed.eliminatedTeams : [],
      teamRosters:
        parsed.teamRosters && typeof parsed.teamRosters === 'object'
          ? { ...buildDefaultTeamRosters(), ...parsed.teamRosters }
          : buildDefaultTeamRosters(),
      freeAgents: Array.isArray(parsed.freeAgents)
        ? parsed.freeAgents
        : INITIAL_FREE_AGENTS.map((p) => ({ ...p })).sort((a, b) => b.ovr - a.ovr || b.spd - a.spd),
      pendingFreeAgentPicks:
        typeof parsed.pendingFreeAgentPicks === 'number' ? parsed.pendingFreeAgentPicks : 0,
      pendingBonusAnnexations: 0,
    };
  } catch {
    return null;
  }
}

export function saveCampaign(state: CampaignState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearSavedCampaign(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Simulates a realistic NFL matchup between the player's empire and a defending rival.
 */
export function simulateQuickMatch(
  playerTeamId: string,
  defenderTeamId: string,
  targetTerritoryId: string,
  upgrades: EmpireUpgrades,
  difficulty: Difficulty,
  isOpponentCapital: boolean,
  teamsMap: Record<string, NFLTeam> = NFL_TEAM_MAP
): MatchResult {
  const player = teamsMap[playerTeamId] ?? NFL_TEAM_MAP[playerTeamId];
  const opp = teamsMap[defenderTeamId] ?? NFL_TEAM_MAP[defenderTeamId];

  const diffMod = difficulty === 'ROOKIE' ? 6 : difficulty === 'ALL_MADDEN' ? -5 : 1;
  const pOvr =
    player.ovr +
    Math.round((upgrades.offenseBoost + upgrades.defenseBoost + upgrades.speedBoost) * 0.45) +
    diffMod;
  const oOvr = opp.ovr;

  const pBase = 17 + (pOvr - 80) * 0.65 + (Math.random() * 18 - 6);
  const oBase = 17 + (oOvr - 80) * 0.65 + (Math.random() * 18 - 6);

  const snapScore = (raw: number) => {
    const tds = Math.max(0, Math.floor(raw / 7));
    const rem = raw - tds * 7;
    const fgs = rem >= 3 ? Math.min(2, Math.floor(rem / 3)) : 0;
    return tds * 7 + fgs * 3;
  };

  let pScore = snapScore(Math.max(3, pBase));
  let oScore = snapScore(Math.max(3, oBase));
  if (pScore === oScore) {
    if (Math.random() < 0.5 + (pOvr - oOvr) * 0.025) {
      pScore += 3;
    } else {
      oScore += 3;
    }
  }

  const won = pScore > oScore;
  const margin = pScore - oScore;
  const bonusAnnexations = 0;
  const warChestEarned = won ? 105 + Math.max(0, margin) * 5 + (isOpponentCapital ? 75 : 0) : 40;

  const splitQuarters = (total: number) => {
    const q = [0, 0, 0, 0];
    let left = total;
    while (left >= 7) {
      q[Math.floor(Math.random() * 4)] += 7;
      left -= 7;
    }
    while (left >= 3) {
      q[Math.floor(Math.random() * 4)] += 3;
      left -= 3;
    }
    if (left > 0) q[3] += left;
    return q;
  };

  return {
    won,
    targetTerritoryId,
    attackerTeamId: playerTeamId,
    defenderTeamId,
    simulated: true,
    bonusAnnexations,
    warChestEarned,
    stats: {
      playerScore: pScore,
      opponentScore: oScore,
      playerPassYards: 185 + Math.floor(Math.random() * 155),
      playerRushYards: 75 + Math.floor(Math.random() * 115),
      opponentTotalYards: 220 + Math.floor(Math.random() * 165),
      playerTurnovers: won ? Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 2),
      opponentTurnovers: won ? 1 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 2),
      quarterScores: {
        player: splitQuarters(pScore),
        opponent: splitQuarters(oScore),
      },
    },
  };
}

/**
 * Runs 3-4 AI border clashes / neutral state expansions each week so rival empires grow state-by-state.
 */
export function runAiImperialismSkirmishes(
  ownership: Record<string, string | null>,
  playerTeamId: string | null,
  week: number,
  mapData: USMapData,
  teamsMap: Record<string, NFLTeam> = NFL_TEAM_MAP,
  maxBattles = 4
): {
  updatedOwnership: Record<string, string | null>;
  entries: CampaignLogEntry[];
  losers: string[];
  outcomes: { winnerId: string; loserId: string }[];
} {
  const nextOwnership = { ...ownership };
  const entries: CampaignLogEntry[] = [];
  const losers: string[] = [];
  const outcomes: { winnerId: string; loserId: string }[] = [];

  const candidateEdges: { attackerTerrId: string; targetTerrId: string }[] = [];
  for (const terr of mapData.territoryList) {
    const ownerA = nextOwnership[terr.id];
    if (!ownerA || (playerTeamId && ownerA === playerTeamId)) continue;
    for (const nId of terr.neighbors) {
      const ownerB = nextOwnership[nId];
      if (ownerB !== ownerA && (!playerTeamId || ownerB !== playerTeamId)) {
        candidateEdges.push({ attackerTerrId: terr.id, targetTerrId: nId });
      }
    }
  }

  for (let i = candidateEdges.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidateEdges[i], candidateEdges[j]] = [candidateEdges[j], candidateEdges[i]];
  }

  const usedEmpires = new Set<string>();

  for (const edge of candidateEdges) {
    if (entries.length >= maxBattles) break;
    const ownerA = nextOwnership[edge.attackerTerrId];
    const ownerB = nextOwnership[edge.targetTerrId];
    if (!ownerA || ownerA === ownerB) continue;
    if (usedEmpires.has(ownerA)) continue;
    if (ownerB && usedEmpires.has(ownerB)) continue;

    const teamA = teamsMap[ownerA] ?? NFL_TEAM_MAP[ownerA];
    const targetTerr = mapData.territories[edge.targetTerrId];
    usedEmpires.add(ownerA);

    if (!ownerB) {
      // AI claims bordering unclaimed neutral state
      nextOwnership[edge.targetTerrId] = ownerA;
      entries.push({
        id: `ai-${week}-${edge.targetTerrId}-${Math.random().toString(36).slice(2, 6)}`,
        week,
        type: 'AI_CONQUEST',
        headline: `${teamA.name} claim ${targetTerr.name}`,
        detail: `${teamA.abbr} expands into the open state of ${targetTerr.name}.`,
      });
      continue;
    }

    const teamB = teamsMap[ownerB] ?? NFL_TEAM_MAP[ownerB];
    usedEmpires.add(ownerB);
    const winProbA = 0.5 + (teamA.ovr - teamB.ovr) * 0.03;

    if (Math.random() < winProbA) {
      nextOwnership[edge.targetTerrId] = ownerA;
      losers.push(ownerB);
      outcomes.push({ winnerId: ownerA, loserId: ownerB });
      entries.push({
        id: `ai-${week}-${edge.targetTerrId}-${Math.random().toString(36).slice(2, 6)}`,
        week,
        type: 'AI_CONQUEST',
        headline: `${teamA.name} seize ${targetTerr.name} from ${teamB.name}`,
        detail: `${teamA.abbr} wins a regional border clash — AI drafts 1 random ${teamB.abbr} player to ${teamA.abbr} and sends the rest to Free Agency.`,
      });
    } else {
      const attackerTerr = mapData.territories[edge.attackerTerrId];
      nextOwnership[edge.attackerTerrId] = ownerB;
      losers.push(ownerA);
      outcomes.push({ winnerId: ownerB, loserId: ownerA });
      entries.push({
        id: `ai-${week}-${edge.attackerTerrId}-${Math.random().toString(36).slice(2, 6)}`,
        week,
        type: 'AI_CONQUEST',
        headline: `${teamB.name} counter-attack and take ${attackerTerr.name}`,
        detail: `${teamB.abbr} pushes back ${teamA.abbr} — AI drafts 1 random ${teamA.abbr} player to ${teamB.abbr} and sends the rest to Free Agency.`,
      });
    }
  }

  return { updatedOwnership: nextOwnership, entries, losers, outcomes };
}

export interface EmpireStanding {
  teamId: string;
  territories: number;
  counties: number;
}

export function computeEmpireStandings(
  ownership: Record<string, string | null>,
  mapData: USMapData
): EmpireStanding[] {
  const map: Record<string, EmpireStanding> = {};

  for (const terr of mapData.territoryList) {
    const ownerId = ownership[terr.id];
    if (!ownerId) continue;
    if (!map[ownerId]) {
      map[ownerId] = { teamId: ownerId, territories: 0, counties: 0 };
    }
    map[ownerId].territories += 1;
    map[ownerId].counties += terr.countyCount;
  }

  return Object.values(map).sort((a, b) => {
    if (b.territories !== a.territories) return b.territories - a.territories;
    return b.counties - a.counties;
  });
}
