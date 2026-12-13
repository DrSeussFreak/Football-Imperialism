import { geoAlbersUsa, geoPath } from 'd3-geo';
import * as topojson from 'topojson-client';
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification';
import usAtlasCounties from 'us-atlas/counties-albers-10m.json';
import { NFL_TEAMS } from '../data/nflTeams';
import { TerritoryGeometry, USMapData } from '../types/game';

interface USCountiesTopology extends Topology {
  objects: {
    counties: GeometryCollection<{ name: string }>;
    states: GeometryCollection<{ name: string }>;
    nation: GeometryCollection<{ name: string }>;
  };
}

let cachedMapData: USMapData | null = null;

// Single-team US states: state FIPS -> exact NFL team ID & state info
const SINGLE_TEAM_STATES: Record<
  string,
  { teamId: string; name: string; stateCode: string }
> = {
  '04': { teamId: 'ARI', name: 'Arizona', stateCode: 'AZ' },
  '08': { teamId: 'DEN', name: 'Colorado', stateCode: 'CO' },
  '11': { teamId: 'WAS', name: 'Virginia & DC', stateCode: 'VA' },
  '13': { teamId: 'ATL', name: 'Georgia', stateCode: 'GA' },
  '17': { teamId: 'CHI', name: 'Illinois', stateCode: 'IL' },
  '18': { teamId: 'IND', name: 'Indiana', stateCode: 'IN' },
  '22': { teamId: 'NO', name: 'Louisiana', stateCode: 'LA' },
  '24': { teamId: 'BAL', name: 'Maryland', stateCode: 'MD' },
  '25': { teamId: 'NE', name: 'Massachusetts', stateCode: 'MA' },
  '26': { teamId: 'DET', name: 'Michigan', stateCode: 'MI' },
  '27': { teamId: 'MIN', name: 'Minnesota', stateCode: 'MN' },
  '29': { teamId: 'KC', name: 'Missouri', stateCode: 'MO' },
  '32': { teamId: 'LV', name: 'Nevada', stateCode: 'NV' },
  '34': { teamId: 'NYG', name: 'New Jersey', stateCode: 'NJ' },
  '37': { teamId: 'CAR', name: 'North Carolina', stateCode: 'NC' },
  '47': { teamId: 'TEN', name: 'Tennessee', stateCode: 'TN' },
  '51': { teamId: 'WAS', name: 'Virginia & DC', stateCode: 'VA' },
  '53': { teamId: 'SEA', name: 'Washington', stateCode: 'WA' },
  '55': { teamId: 'GB', name: 'Wisconsin', stateCode: 'WI' },
};

// Multi-team US states: split strictly inside the state's borders among the state's NFL franchises
const MULTI_TEAM_STATES: Record<
  string,
  {
    stateCode: string;
    teams: { teamId: string; regionName: string }[];
  }
> = {
  '06': {
    stateCode: 'CA',
    teams: [
      { teamId: 'SF', regionName: 'Northern California' },
      { teamId: 'LAR', regionName: 'Los Angeles, CA' },
      { teamId: 'LAC', regionName: 'Southern California' },
    ],
  },
  '12': {
    stateCode: 'FL',
    teams: [
      { teamId: 'JAX', regionName: 'North Florida' },
      { teamId: 'TB', regionName: 'Central Florida' },
      { teamId: 'MIA', regionName: 'South Florida' },
    ],
  },
  '36': {
    stateCode: 'NY',
    teams: [
      { teamId: 'BUF', regionName: 'Upstate New York' },
      { teamId: 'NYJ', regionName: 'NYC & Long Island' },
    ],
  },
  '39': {
    stateCode: 'OH',
    teams: [
      { teamId: 'CLE', regionName: 'Northern Ohio' },
      { teamId: 'CIN', regionName: 'Southern Ohio' },
    ],
  },
  '42': {
    stateCode: 'PA',
    teams: [
      { teamId: 'PIT', regionName: 'Western Pennsylvania' },
      { teamId: 'PHI', regionName: 'Eastern Pennsylvania' },
    ],
  },
  '48': {
    stateCode: 'TX',
    teams: [
      { teamId: 'DAL', regionName: 'North & West Texas' },
      { teamId: 'HOU', regionName: 'Gulf & South Texas' },
    ],
  },
};

// Non-NFL US states: start as unclaimed neutral states that can be conquered along state borders
const NEUTRAL_STATES: Record<
  string,
  { id: string; name: string; stateCode: string; garrisonTeamId: string }
> = {
  '01': { id: 'ST_AL', name: 'Alabama', stateCode: 'AL', garrisonTeamId: 'ATL' },
  '02': { id: 'ST_AK', name: 'Alaska', stateCode: 'AK', garrisonTeamId: 'SEA' },
  '05': { id: 'ST_AR', name: 'Arkansas', stateCode: 'AR', garrisonTeamId: 'DAL' },
  '09': { id: 'ST_CT', name: 'Connecticut', stateCode: 'CT', garrisonTeamId: 'NE' },
  '10': { id: 'ST_DE', name: 'Delaware', stateCode: 'DE', garrisonTeamId: 'PHI' },
  '15': { id: 'ST_HI', name: 'Hawaii', stateCode: 'HI', garrisonTeamId: 'SF' },
  '16': { id: 'ST_ID', name: 'Idaho', stateCode: 'ID', garrisonTeamId: 'SEA' },
  '19': { id: 'ST_IA', name: 'Iowa', stateCode: 'IA', garrisonTeamId: 'MIN' },
  '20': { id: 'ST_KS', name: 'Kansas', stateCode: 'KS', garrisonTeamId: 'KC' },
  '21': { id: 'ST_KY', name: 'Kentucky', stateCode: 'KY', garrisonTeamId: 'CIN' },
  '23': { id: 'ST_ME', name: 'Maine', stateCode: 'ME', garrisonTeamId: 'NE' },
  '28': { id: 'ST_MS', name: 'Mississippi', stateCode: 'MS', garrisonTeamId: 'NO' },
  '30': { id: 'ST_MT', name: 'Montana', stateCode: 'MT', garrisonTeamId: 'SEA' },
  '31': { id: 'ST_NE', name: 'Nebraska', stateCode: 'NE', garrisonTeamId: 'KC' },
  '33': { id: 'ST_NH', name: 'New Hampshire', stateCode: 'NH', garrisonTeamId: 'NE' },
  '35': { id: 'ST_NM', name: 'New Mexico', stateCode: 'NM', garrisonTeamId: 'ARI' },
  '38': { id: 'ST_ND', name: 'North Dakota', stateCode: 'ND', garrisonTeamId: 'MIN' },
  '40': { id: 'ST_OK', name: 'Oklahoma', stateCode: 'OK', garrisonTeamId: 'DAL' },
  '41': { id: 'ST_OR', name: 'Oregon', stateCode: 'OR', garrisonTeamId: 'SEA' },
  '44': { id: 'ST_RI', name: 'Rhode Island', stateCode: 'RI', garrisonTeamId: 'NE' },
  '45': { id: 'ST_SC', name: 'South Carolina', stateCode: 'SC', garrisonTeamId: 'CAR' },
  '46': { id: 'ST_SD', name: 'South Dakota', stateCode: 'SD', garrisonTeamId: 'MIN' },
  '49': { id: 'ST_UT', name: 'Utah', stateCode: 'UT', garrisonTeamId: 'DEN' },
  '50': { id: 'ST_VT', name: 'Vermont', stateCode: 'VT', garrisonTeamId: 'NE' },
  '54': { id: 'ST_WV', name: 'West Virginia', stateCode: 'WV', garrisonTeamId: 'PIT' },
  '56': { id: 'ST_WY', name: 'Wyoming', stateCode: 'WY', garrisonTeamId: 'DEN' },
};

// Sea-lane and metro bridge connections so Alaska, Hawaii, Long Island, and Great Lakes stay cleanly connected
const EXTRA_NEIGHBOR_PAIRS: [string, string][] = [
  ['ST_AK', 'SEA'],
  ['ST_AK', 'ST_OR'],
  ['ST_HI', 'SF'],
  ['ST_HI', 'LAR'],
  ['ST_HI', 'LAC'],
  ['NYJ', 'NYG'],
  ['NYJ', 'ST_CT'],
  ['NYJ', 'BUF'],
  ['NYG', 'PHI'],
  ['NYG', 'ST_DE'],
  ['ST_RI', 'NE'],
  ['ST_RI', 'ST_CT'],
  ['ST_DE', 'BAL'],
  ['ST_DE', 'PHI'],
  ['DET', 'GB'],
  ['DET', 'CLE'],
];

// Fine label nudges for compact Northeast / SoCal / Florida regions
const LABEL_OFFSETS: Record<string, [number, number]> = {
  NYG: [5, 2],
  NYJ: [16, 12],
  ST_RI: [10, 8],
  ST_DE: [10, 4],
  ST_CT: [2, 3],
  BAL: [4, -4],
  WAS: [-4, 4],
  NE: [2, -2],
  LAR: [-6, -2],
  LAC: [4, 8],
  MIA: [4, 6],
  TB: [-4, 2],
  DET: [6, 12],
  NO: [-6, 4],
  ST_HI: [0, -2],
};

export function buildUSImperialismMap(): USMapData {
  if (cachedMapData) return cachedMapData;

  const topology = usAtlasCounties as unknown as USCountiesTopology;
  const projection = geoAlbersUsa().scale(1300).translate([487.5, 305]);
  const pathGen = geoPath();

  const teamCoords: Record<string, [number, number]> = {};
  for (const team of NFL_TEAMS) {
    const projected = projection([team.lon, team.lat]);
    teamCoords[team.id] = projected ?? [487.5, 305];
  }

  const countiesCollection = topology.objects.counties;
  const countyGeoms = countiesCollection.geometries;
  const countyFeatures = topojson.feature(topology, countiesCollection).features;

  // Prepare territory metadata registry (32 NFL home territories + 26 neutral states = 58)
  const metaMap: Record<
    string,
    {
      id: string;
      name: string;
      stateCode: string;
      homeTeamId: string | null;
      garrisonTeamId: string;
    }
  > = {};

  for (const info of Object.values(SINGLE_TEAM_STATES)) {
    metaMap[info.teamId] = {
      id: info.teamId,
      name: info.name,
      stateCode: info.stateCode,
      homeTeamId: info.teamId,
      garrisonTeamId: info.teamId,
    };
  }

  for (const stateGroup of Object.values(MULTI_TEAM_STATES)) {
    for (const t of stateGroup.teams) {
      metaMap[t.teamId] = {
        id: t.teamId,
        name: t.regionName,
        stateCode: stateGroup.stateCode,
        homeTeamId: t.teamId,
        garrisonTeamId: t.teamId,
      };
    }
  }

  for (const neutral of Object.values(NEUTRAL_STATES)) {
    metaMap[neutral.id] = {
      id: neutral.id,
      name: neutral.name,
      stateCode: neutral.stateCode,
      homeTeamId: null,
      garrisonTeamId: neutral.garrisonTeamId,
    };
  }

  const territoryCountyIndices: Record<string, number[]> = {};
  const territoryCentroidAcc: Record<string, { sumX: number; sumY: number; weight: number }> = {};
  for (const id of Object.keys(metaMap)) {
    territoryCountyIndices[id] = [];
    territoryCentroidAcc[id] = { sumX: 0, sumY: 0, weight: 0 };
  }

  const countyTerritoryId: string[] = new Array(countyGeoms.length);

  for (let i = 0; i < countyFeatures.length; i++) {
    const feature = countyFeatures[i];
    const fips = String(feature.id ?? '').padStart(5, '0');
    const stateFips = fips.slice(0, 2);
    const centroid = pathGen.centroid(feature);
    const area = Math.max(1, pathGen.area(feature));

    let assignedId: string | null = null;

    if (SINGLE_TEAM_STATES[stateFips]) {
      assignedId = SINGLE_TEAM_STATES[stateFips].teamId;
    } else if (MULTI_TEAM_STATES[stateFips]) {
      // Split ONLY among NFL teams inside this exact state!
      const stateTeams = MULTI_TEAM_STATES[stateFips].teams;
      if (Number.isFinite(centroid[0]) && Number.isFinite(centroid[1])) {
        let bestDistSq = Infinity;
        for (const t of stateTeams) {
          const [tx, ty] = teamCoords[t.teamId];
          const dx = centroid[0] - tx;
          const dy = centroid[1] - ty;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            assignedId = t.teamId;
          }
        }
      } else {
        assignedId = stateTeams[0].teamId;
      }
    } else if (NEUTRAL_STATES[stateFips]) {
      assignedId = NEUTRAL_STATES[stateFips].id;
    }

    if (!assignedId) continue;

    countyTerritoryId[i] = assignedId;
    territoryCountyIndices[assignedId].push(i);

    if (Number.isFinite(centroid[0]) && Number.isFinite(centroid[1])) {
      const acc = territoryCentroidAcc[assignedId];
      acc.sumX += centroid[0] * area;
      acc.sumY += centroid[1] * area;
      acc.weight += area;
    }
  }

  // Build exact geographic adjacency graph from shared county arcs
  const countyNeighbors = topojson.neighbors(countyGeoms);
  const neighborSets: Record<string, Set<string>> = {};
  for (const id of Object.keys(metaMap)) {
    neighborSets[id] = new Set();
  }

  for (let i = 0; i < countyNeighbors.length; i++) {
    const terrA = countyTerritoryId[i];
    if (!terrA) continue;
    const adj = countyNeighbors[i];
    for (let j = 0; j < adj.length; j++) {
      const terrB = countyTerritoryId[adj[j]];
      if (terrB && terrA !== terrB) {
        neighborSets[terrA].add(terrB);
        neighborSets[terrB].add(terrA);
      }
    }
  }

  for (const [a, b] of EXTRA_NEIGHBOR_PAIRS) {
    if (neighborSets[a] && neighborSets[b]) {
      neighborSets[a].add(b);
      neighborSets[b].add(a);
    }
  }

  // Merge counties into 58 crisp state-aligned SVG paths
  const territories: Record<string, TerritoryGeometry> = {};
  const territoryList: TerritoryGeometry[] = [];

  for (const [id, meta] of Object.entries(metaMap)) {
    const indices = territoryCountyIndices[id];
    if (!indices || indices.length === 0) continue;

    const geoms = indices.map((idx) => countyGeoms[idx]) as Array<Polygon | MultiPolygon>;
    const mergedGeo = topojson.merge(topology, geoms);
    const pathD = pathGen(mergedGeo) ?? '';

    const acc = territoryCentroidAcc[id];
    const fallbackCoord = meta.homeTeamId ? teamCoords[meta.homeTeamId] : [487.5, 305];
    const rawX = acc.weight > 0 ? acc.sumX / acc.weight : fallbackCoord[0];
    const rawY = acc.weight > 0 ? acc.sumY / acc.weight : fallbackCoord[1];
    const offset = LABEL_OFFSETS[id] ?? [0, 0];

    const territory: TerritoryGeometry = {
      id: meta.id,
      name: meta.name,
      stateCode: meta.stateCode,
      homeTeamId: meta.homeTeamId,
      garrisonTeamId: meta.garrisonTeamId,
      pathD,
      labelX: rawX + offset[0],
      labelY: rawY + offset[1],
      countyCount: indices.length,
      areaWeight: Math.round(acc.weight),
      neighbors: Array.from(neighborSets[id]).sort(),
    };

    territories[id] = territory;
    territoryList.push(territory);
  }

  const stateBordersD =
    pathGen(topojson.mesh(topology, topology.objects.states, (a, b) => a !== b)) ?? '';
  const nationBorderD =
    pathGen(topojson.mesh(topology, topology.objects.nation)) ?? '';

  cachedMapData = {
    territories,
    territoryList,
    stateBordersD,
    nationBorderD,
  };

  return cachedMapData;
}

/**
 * Returns all territory IDs (enemy OR unclaimed neutral states) currently adjacent to ANY territory owned by `empireTeamId`.
 */
export function getAttackableTerritories(
  empireTeamId: string,
  ownership: Record<string, string | null>,
  mapData: USMapData
): string[] {
  const attackable = new Set<string>();
  for (const territory of mapData.territoryList) {
    if (ownership[territory.id] === empireTeamId) {
      for (const nId of territory.neighbors) {
        if (ownership[nId] !== empireTeamId) {
          attackable.add(nId);
        }
      }
    }
  }
  return Array.from(attackable);
}

/**
 * Finds the player's closest owned territory bordering `targetTerritoryId` (for drawing attack vectors).
 */
export function getAttackOriginTerritory(
  empireTeamId: string,
  targetTerritoryId: string,
  ownership: Record<string, string | null>,
  mapData: USMapData
): TerritoryGeometry | null {
  const target = mapData.territories[targetTerritoryId];
  if (!target) return null;

  let best: TerritoryGeometry | null = null;
  let bestDist = Infinity;

  for (const nId of target.neighbors) {
    if (ownership[nId] === empireTeamId) {
      const candidate = mapData.territories[nId];
      const dx = candidate.labelX - target.labelX;
      const dy = candidate.labelY - target.labelY;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = candidate;
      }
    }
  }
  return best;
}

/**
 * Resolves which NFL team defends a target territory (current owner, or a rival frontier garrison for unclaimed states).
 */
export function getDefenderTeamId(
  territoryId: string,
  ownership: Record<string, string | null>,
  playerTeamId: string,
  mapData: USMapData
): string {
  const currentOwner = ownership[territoryId];
  if (currentOwner) return currentOwner;

  const terr = mapData.territories[territoryId];
  if (!terr) return playerTeamId === 'KC' ? 'BUF' : 'KC';

  // If the neutral state's nearest team is not the player, use it; otherwise pick a nearby rival!
  if (terr.garrisonTeamId !== playerTeamId) {
    return terr.garrisonTeamId;
  }

  for (const nId of terr.neighbors) {
    const nOwner = ownership[nId];
    if (nOwner && nOwner !== playerTeamId) return nOwner;
    const nTerr = mapData.territories[nId];
    if (nTerr && nTerr.garrisonTeamId !== playerTeamId) return nTerr.garrisonTeamId;
  }

  return playerTeamId === 'KC' ? 'DEN' : 'KC';
}
