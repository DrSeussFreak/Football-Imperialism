import { ActivePowerEffect, PowerEffectDef } from '../types/game';

/**
 * Pool of 10 Football Power-Ups and 5 Football Power-Downs (15 total).
 * On every new campaign or restart, 5 Power-Ups and 2 Power-Downs are randomly selected
 * and placed across random unclaimed white US states.
 */
export const POWER_EFFECTS: PowerEffectDef[] = [
  // 10 Power-Ups
  {
    id: 'turbo_jets',
    name: 'Turbo Jets',
    kind: 'POWER_UP',
    offDelta: 2,
    defDelta: 0,
    spdDelta: 8,
    durationGames: 2,
    summary: '+8 SPD · +2 OFF',
    description: 'Blazing breakaway speed for receivers, backs, and pursuit defenders.',
    color: '#059669',
  },
  {
    id: 'air_raid',
    name: 'Air Raid Surge',
    kind: 'POWER_UP',
    offDelta: 7,
    defDelta: 0,
    spdDelta: 2,
    durationGames: 2,
    summary: '+7 OFF · +2 SPD',
    description: 'Pinpoint passing windows and explosive yards after catch.',
    color: '#0D9488',
  },
  {
    id: 'lockdown_d',
    name: 'Lockdown Fortress',
    kind: 'POWER_UP',
    offDelta: 0,
    defDelta: 8,
    spdDelta: 2,
    durationGames: 2,
    summary: '+8 DEF · +2 SPD',
    description: 'Suffocating man coverage and relentless pass rush pressure.',
    color: '#10B981',
  },
  {
    id: 'superstar_mode',
    name: 'Superstar Mode',
    kind: 'POWER_UP',
    offDelta: 5,
    defDelta: 5,
    spdDelta: 5,
    durationGames: 2,
    summary: '+5 ALL STATS',
    description: 'Full-team takeover surge across offense, defense, and speed.',
    color: '#D97706',
  },
  {
    id: 'clutch_momentum',
    name: 'Clutch Momentum',
    kind: 'POWER_UP',
    offDelta: 5,
    defDelta: 3,
    spdDelta: 3,
    durationGames: 2,
    summary: '+5 OFF · +3 DEF/SPD',
    description: 'Red-hot playoff energy powers fourth-quarter comebacks.',
    color: '#16A34A',
  },
  {
    id: 'blitz_package',
    name: 'Blitz Package',
    kind: 'POWER_UP',
    offDelta: 0,
    defDelta: 7,
    spdDelta: 4,
    durationGames: 2,
    summary: '+7 DEF · +4 SPD',
    description: 'Exotic edge pressure collapses the pocket on every snap.',
    color: '#059669',
  },
  {
    id: 'ground_pound',
    name: 'Ground & Pound',
    kind: 'POWER_UP',
    offDelta: 6,
    defDelta: 4,
    spdDelta: 0,
    durationGames: 2,
    summary: '+6 OFF · +4 DEF',
    description: 'Dominant trench play bullies opposing lines all game long.',
    color: '#0D9488',
  },
  {
    id: 'home_field_roar',
    name: 'Home Field Roar',
    kind: 'POWER_UP',
    offDelta: 4,
    defDelta: 6,
    spdDelta: 1,
    durationGames: 3,
    summary: '+6 DEF · +4 OFF (3g)',
    description: 'Deafening stadium energy lifts your roster for three straight games.',
    color: '#10B981',
  },
  {
    id: 'deep_threat',
    name: 'Deep Threat',
    kind: 'POWER_UP',
    offDelta: 6,
    defDelta: 0,
    spdDelta: 6,
    durationGames: 2,
    summary: '+6 OFF · +6 SPD',
    description: 'Vertical burners stretch the secondary for explosive big plays.',
    color: '#D97706',
  },
  {
    id: 'dynasty_focus',
    name: 'Dynasty Focus',
    kind: 'POWER_UP',
    offDelta: 4,
    defDelta: 4,
    spdDelta: 4,
    durationGames: 3,
    summary: '+4 ALL STATS (3g)',
    description: 'Championship discipline sharpens every unit across three games.',
    color: '#16A34A',
  },

  // 5 Power-Downs
  {
    id: 'heavy_boots',
    name: 'Heavy Boots',
    kind: 'POWER_DOWN',
    offDelta: -2,
    defDelta: 0,
    spdDelta: -8,
    durationGames: 2,
    summary: '-8 SPD · -2 OFF',
    description: 'Mud-soaked cleats slow every player down across the turf.',
    color: '#BE123C',
  },
  {
    id: 'injury_bug',
    name: 'Injury Bug',
    kind: 'POWER_DOWN',
    offDelta: -6,
    defDelta: -6,
    spdDelta: -4,
    durationGames: 2,
    summary: '-6 OFF/DEF · -4 SPD',
    description: 'Banged-up depth chart drags down every unit on the field.',
    color: '#B91C1C',
  },
  {
    id: 'butterfingers',
    name: 'Butterfingers',
    kind: 'POWER_DOWN',
    offDelta: -7,
    defDelta: 0,
    spdDelta: -2,
    durationGames: 2,
    summary: '-7 OFF · -2 SPD',
    description: 'Costly drops and mistimed throws stall offensive drives.',
    color: '#E11D48',
  },
  {
    id: 'blown_coverage',
    name: 'Blown Coverage',
    kind: 'POWER_DOWN',
    offDelta: 0,
    defDelta: -8,
    spdDelta: -2,
    durationGames: 2,
    summary: '-8 DEF · -2 SPD',
    description: 'Miscommunications in the secondary leave receivers wide open.',
    color: '#BE123C',
  },
  {
    id: 'road_fatigue',
    name: 'Road Fatigue',
    kind: 'POWER_DOWN',
    offDelta: -4,
    defDelta: -4,
    spdDelta: -4,
    durationGames: 2,
    summary: '-4 ALL STATS',
    description: 'Brutal cross-country travel drains stamina on both sides of the ball.',
    color: '#B91C1C',
  },
];

export const POWER_EFFECT_MAP: Record<string, PowerEffectDef> = Object.fromEntries(
  POWER_EFFECTS.map((e) => [e.id, e])
);

export const POWER_UPS = POWER_EFFECTS.filter((e) => e.kind === 'POWER_UP');
export const POWER_DOWNS = POWER_EFFECTS.filter((e) => e.kind === 'POWER_DOWN');

export function computePowerDeltas(effects?: ActivePowerEffect[]): {
  offDelta: number;
  defDelta: number;
  spdDelta: number;
  ovrDelta: number;
} {
  if (!effects || effects.length === 0) {
    return { offDelta: 0, defDelta: 0, spdDelta: 0, ovrDelta: 0 };
  }
  let offDelta = 0;
  let defDelta = 0;
  let spdDelta = 0;
  for (const active of effects) {
    const def = POWER_EFFECT_MAP[active.effectId];
    if (!def) continue;
    offDelta += def.offDelta;
    defDelta += def.defDelta;
    spdDelta += def.spdDelta;
  }
  const ovrDelta = Math.round((offDelta + defDelta) * 0.5 + spdDelta * 0.15);
  return { offDelta, defDelta, spdDelta, ovrDelta };
}
