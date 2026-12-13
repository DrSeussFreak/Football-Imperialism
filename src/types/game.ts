export type Conference = 'AFC' | 'NFC';
export type Division = 'North' | 'South' | 'East' | 'West';

export interface RosterPlayer {
  name: string;
  position: 'QB' | 'RB' | 'WR' | 'TE' | 'OL' | 'EDGE' | 'DT' | 'LB' | 'CB' | 'S';
  jersey: number;
  ovr: number;
  spd: number;
  formerTeamId?: string;
}

export interface NFLTeam {
  id: string;
  city: string;
  name: string;
  abbr: string;
  conference: Conference;
  division: Division;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  stadium: string;
  lon: number;
  lat: number;
  offense: number; // 70 - 99
  defense: number; // 70 - 99
  speed: number;   // 70 - 99
  ovr: number;     // Madden 26 overall rating
  stars: {
    qb: string;
    rb: string;
    wr: string;
    def: string;
  };
  roster: RosterPlayer[];
}

export interface TerritoryGeometry {
  id: string;                 // Territory ID ('DEN', 'DAL', or 'ST_KS' for neutral states)
  name: string;               // Display name ('Colorado', 'North Texas', 'Kansas')
  stateCode: string;          // 2-letter US state postal code ('CO', 'TX', 'KS')
  homeTeamId: string | null;  // Original NFL franchise ID if this is an NFL home state/region, else null
  garrisonTeamId: string;     // Nearest NFL franchise defending this region if unclaimed
  pathD: string;              // Merged SVG path in 975x610 AlbersUSA
  labelX: number;             // Optimal crest/label X
  labelY: number;             // Optimal crest/label Y
  countyCount: number;        // Number of US counties in this territory
  areaWeight: number;         // Approximate visual area
  neighbors: string[];        // Adjacent territory IDs
}

export interface USMapData {
  territories: Record<string, TerritoryGeometry>;
  territoryList: TerritoryGeometry[];
  stateBordersD: string;
  nationBorderD: string;
}

export type Difficulty = 'ROOKIE' | 'PRO' | 'ALL_MADDEN';
export type QuarterLength = 45 | 75 | 120; // seconds per quarter

export interface EmpireUpgrades {
  offenseBoost: number;
  defenseBoost: number;
  speedBoost: number;
}

export interface CampaignLogEntry {
  id: string;
  week: number;
  type: 'PLAYER_WIN' | 'PLAYER_LOSS' | 'ANNEX' | 'AI_CONQUEST' | 'UPGRADE' | 'FREE_AGENCY';
  headline: string;
  detail: string;
}

export interface MatchStats {
  playerScore: number;
  opponentScore: number;
  playerPassYards: number;
  playerRushYards: number;
  opponentTotalYards: number;
  playerTurnovers: number;
  opponentTurnovers: number;
  quarterScores: { player: number[]; opponent: number[] };
}

export interface AiSpoilTransfer {
  player: RosterPlayer;
  fromTeamId: string;
  toTeamId: string;
  replacedPlayer?: RosterPlayer | null;
}

export interface MatchResult {
  won: boolean;
  targetTerritoryId: string;
  attackerTeamId?: string;
  defenderTeamId: string;
  stats: MatchStats;
  simulated: boolean;
  bonusAnnexations: number;
  warChestEarned: number;
  aiTransfer?: AiSpoilTransfer | null;
  aiFreeAgentSigning?: {
    player: RosterPlayer;
    toTeamId: string;
  } | null;
}

export type CampaignPhase =
  | 'TITLE_MENU'
  | 'WAR_MAP'
  | 'ANNEX_BONUS'
  | 'MATCH_PLAY'
  | 'VICTORY'
  | 'DEFEAT';

export type PowerEffectKind = 'POWER_UP' | 'POWER_DOWN';

export interface PowerEffectDef {
  id: string;
  name: string;
  kind: PowerEffectKind;
  offDelta: number;
  defDelta: number;
  spdDelta: number;
  durationGames: number;
  summary: string;
  description: string;
  color: string;
}

export interface ActivePowerEffect {
  effectId: string;
  remainingGames: number;
}

export interface CampaignState {
  playerTeamId: string;
  // When true, the user controls all 32 NFL teams simultaneously with instant switching
  controlAllTeams: boolean;
  // Per-team Imperialism win/loss records across all 32 franchises
  teamRecords: Record<string, { wins: number; losses: number }>;
  // Active Power-Ups and Power-Downs per team (teamId -> ActivePowerEffect[])
  teamPowerEffects: Record<string, ActivePowerEffect[]>;
  // Unclaimed territories holding one of the 5 Power-Ups or 2 Power-Downs (territoryId -> effectId)
  territoryPowers: Record<string, string>;
  difficulty: Difficulty;
  quarterLength: QuarterLength;
  week: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  warChest: number;
  upgrades: EmpireUpgrades;
  // Maps territoryId -> current owner teamId, or null if unclaimed neutral US state
  ownership: Record<string, string | null>;
  // Team IDs removed from the Team Wheel after losing a match or being eliminated
  eliminatedTeams: string[];
  // Live customized team rosters (teamId -> RosterPlayer[]) reflecting Free Agency moves
  teamRosters: Record<string, RosterPlayer[]>;
  // Available NFL Free Agents pool
  freeAgents: RosterPlayer[];
  // Free Agency picks earned by landing on unclaimed empty territories
  pendingFreeAgentPicks: number;
  // Pending bonus annexations the player can click on the map after a dominant win
  pendingBonusAnnexations: number;
  lastMatchSummary: MatchResult | null;
  log: CampaignLogEntry[];
}

export type PlayCategory = 'RUN' | 'PASS' | 'SPECIAL';
export type OffensiveSubCategory = 'RUN' | 'SHORT_PASS' | 'DEEP_PASS' | 'SPECIAL';

export interface RoutePoint {
  dx: number; // yards downfield (+ is towards opponent endzone)
  dy: number; // yards lateral (- is up/left, + is down/right)
}

export interface OffensivePlay {
  id: string;
  name: string;
  category: PlayCategory;
  subCategory?: OffensiveSubCategory;
  formation: string;
  description: string;
  rbAction: 'DIVE' | 'SWEEP_TOP' | 'SWEEP_BOT' | 'BLOCK' | 'SCREEN' | 'OPTION';
  routes: {
    wr1: RoutePoint[];
    wr2: RoutePoint[];
    te: RoutePoint[];
  };
}

export interface DefensivePlay {
  id: string;
  name: string;
  formation?: string;
  style: 'ZONE' | 'MAN' | 'BLITZ' | 'GOALLINE';
  description: string;
  rushers: number;
  coverageDepth: number;
}
