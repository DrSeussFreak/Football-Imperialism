import { DefensivePlay, OffensivePlay } from '../types/game';

export const OFFENSIVE_PLAYBOOK: OffensivePlay[] = [
  // ===================== RUN PLAYS (8) =====================
  {
    id: 'hb_dive',
    name: 'HB Power Dive',
    category: 'RUN',
    subCategory: 'RUN',
    formation: 'I-Form',
    description: 'Downhill power run behind lead interior blocks.',
    rbAction: 'DIVE',
    routes: {
      wr1: [{ dx: 10, dy: 0 }],
      wr2: [{ dx: 10, dy: 0 }],
      te: [{ dx: 5, dy: -2 }],
    },
  },
  {
    id: 'hb_iso',
    name: 'HB Iso Blast',
    category: 'RUN',
    subCategory: 'RUN',
    formation: 'I-Form Pro',
    description: 'Hit the A-gap hard on a quick interior iso handoff.',
    rbAction: 'DIVE',
    routes: {
      wr1: [{ dx: 8, dy: 2 }],
      wr2: [{ dx: 8, dy: -2 }],
      te: [{ dx: 4, dy: -4 }],
    },
  },
  {
    id: 'hb_draw',
    name: 'Shotgun HB Draw',
    category: 'RUN',
    subCategory: 'RUN',
    formation: 'Shotgun Spread',
    description: 'Spread the defense wide and burst up the middle seam.',
    rbAction: 'DIVE',
    routes: {
      wr1: [{ dx: 14, dy: -2 }],
      wr2: [{ dx: 14, dy: 2 }],
      te: [{ dx: 9, dy: -4 }],
    },
  },
  {
    id: 'hb_sweep',
    name: 'HB Outside Toss',
    category: 'RUN',
    subCategory: 'RUN',
    formation: 'Singleback',
    description: 'Attack the top perimeter edge with speed to turn the corner.',
    rbAction: 'SWEEP_TOP',
    routes: {
      wr1: [{ dx: 6, dy: 3 }],
      wr2: [{ dx: 12, dy: 0 }],
      te: [{ dx: 4, dy: -6 }],
    },
  },
  {
    id: 'hb_stretch_bot',
    name: 'HB Stretch Right',
    category: 'RUN',
    subCategory: 'RUN',
    formation: 'Singleback Bunch',
    description: 'Stretch the defense to the bottom sideline and cut upfield.',
    rbAction: 'SWEEP_BOT',
    routes: {
      wr1: [{ dx: 12, dy: 0 }],
      wr2: [{ dx: 6, dy: -3 }],
      te: [{ dx: 5, dy: 6 }],
    },
  },
  {
    id: 'hb_counter',
    name: 'HB Counter Weak',
    category: 'RUN',
    subCategory: 'RUN',
    formation: 'Pistol',
    description: 'Misdirection handoff attacking the wide bottom edge.',
    rbAction: 'SWEEP_BOT',
    routes: {
      wr1: [{ dx: 10, dy: 4 }],
      wr2: [{ dx: 8, dy: -2 }],
      te: [{ dx: 5, dy: 5 }],
    },
  },
  {
    id: 'qb_option',
    name: 'QB Read Option',
    category: 'RUN',
    subCategory: 'RUN',
    formation: 'Shotgun',
    description: 'Keep it with your QB to burst outside or cut back inside.',
    rbAction: 'OPTION',
    routes: {
      wr1: [{ dx: 14, dy: -2 }],
      wr2: [{ dx: 14, dy: 2 }],
      te: [{ dx: 6, dy: 5 }],
    },
  },
  {
    id: 'qb_sneak',
    name: 'QB Power Keep',
    category: 'RUN',
    subCategory: 'RUN',
    formation: 'Goal Line',
    description: 'Short-yardage QB keeper surging right behind your center.',
    rbAction: 'OPTION',
    routes: {
      wr1: [{ dx: 6, dy: 3 }],
      wr2: [{ dx: 6, dy: -3 }],
      te: [{ dx: 4, dy: -2 }],
    },
  },

  // ===================== SHORT & QUICK PASS (6) =====================
  {
    id: 'quick_slants',
    name: 'Quick Slants',
    category: 'PASS',
    subCategory: 'SHORT_PASS',
    formation: 'Shotgun Spread',
    description: 'Fast timing slants underneath with a TE seam outlet.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 5, dy: 0 },
        { dx: 16, dy: 11 },
      ],
      wr2: [
        { dx: 5, dy: 0 },
        { dx: 16, dy: -11 },
      ],
      te: [
        { dx: 7, dy: 0 },
        { dx: 14, dy: -4 },
      ],
    },
  },
  {
    id: 'hb_screen',
    name: 'Mesh & Flat',
    category: 'PASS',
    subCategory: 'SHORT_PASS',
    formation: 'Shotgun Bunch',
    description: 'High-percentage crossing mesh routes & quick flat checkdown.',
    rbAction: 'SCREEN',
    routes: {
      wr1: [
        { dx: 4, dy: 2 },
        { dx: 9, dy: 16 },
      ],
      wr2: [
        { dx: 8, dy: 0 },
        { dx: 15, dy: -14 },
      ],
      te: [
        { dx: 3, dy: 5 },
        { dx: 11, dy: 8 },
      ],
    },
  },
  {
    id: 'y_stick',
    name: 'Y-Stick & Out',
    category: 'PASS',
    subCategory: 'SHORT_PASS',
    formation: 'Shotgun Trips',
    description: 'Quick TE stick route paired with a crisp speed out and fade.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 10, dy: -1 },
        { dx: 24, dy: -2 },
      ],
      wr2: [
        { dx: 6, dy: 0 },
        { dx: 7, dy: 6 },
      ],
      te: [
        { dx: 6, dy: 0 },
        { dx: 6, dy: -5 },
      ],
    },
  },
  {
    id: 'curl_flats',
    name: 'Curl Flats',
    category: 'PASS',
    subCategory: 'SHORT_PASS',
    formation: 'Singleback',
    description: 'Classic West Coast hitch/curl routes that beat soft coverage.',
    rbAction: 'SCREEN',
    routes: {
      wr1: [
        { dx: 11, dy: 0 },
        { dx: 9, dy: 3 },
      ],
      wr2: [
        { dx: 11, dy: 0 },
        { dx: 9, dy: -3 },
      ],
      te: [
        { dx: 4, dy: -3 },
        { dx: 8, dy: -11 },
      ],
    },
  },
  {
    id: 'shallow_cross',
    name: 'Shallow Drive',
    category: 'PASS',
    subCategory: 'SHORT_PASS',
    formation: 'Shotgun Empty',
    description: 'High-low dig and shallow drag combo shredding zone coverage.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 12, dy: 0 },
        { dx: 13, dy: 14 },
      ],
      wr2: [
        { dx: 4, dy: 0 },
        { dx: 7, dy: -16 },
      ],
      te: [
        { dx: 9, dy: 0 },
        { dx: 16, dy: 5 },
      ],
    },
  },
  {
    id: 'rb_screen_drags',
    name: 'Double Drags & Screen',
    category: 'PASS',
    subCategory: 'SHORT_PASS',
    formation: 'Shotgun Split',
    description: 'Safe underneath drags and RB slip screen against heavy blitzes.',
    rbAction: 'SCREEN',
    routes: {
      wr1: [
        { dx: 5, dy: 0 },
        { dx: 8, dy: 15 },
      ],
      wr2: [
        { dx: 14, dy: 0 },
        { dx: 24, dy: -6 },
      ],
      te: [
        { dx: 5, dy: -2 },
        { dx: 8, dy: -14 },
      ],
    },
  },

  // ===================== DEEP & PLAY-ACTION PASS (8) =====================
  {
    id: 'pa_deep_post',
    name: 'PA Deep Post',
    category: 'PASS',
    subCategory: 'DEEP_PASS',
    formation: 'Play Action',
    description: 'High-reward deep post over the middle with corner & drag outlets.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 12, dy: 0 },
        { dx: 28, dy: 9 },
      ],
      wr2: [
        { dx: 10, dy: 0 },
        { dx: 22, dy: 6 },
      ],
      te: [
        { dx: 4, dy: 0 },
        { dx: 7, dy: -13 },
      ],
    },
  },
  {
    id: 'pa_boot_over',
    name: 'PA Boot Over',
    category: 'PASS',
    subCategory: 'DEEP_PASS',
    formation: 'I-Form PA',
    description: 'Roll out on play-action with deep crossing routes across the field.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 10, dy: 1 },
        { dx: 22, dy: 17 },
      ],
      wr2: [
        { dx: 14, dy: 0 },
        { dx: 26, dy: -3 },
      ],
      te: [
        { dx: 5, dy: 3 },
        { dx: 13, dy: 12 },
      ],
    },
  },
  {
    id: 'pa_crossers',
    name: 'PA Deep Crossers',
    category: 'PASS',
    subCategory: 'DEEP_PASS',
    formation: 'Singleback PA',
    description: 'Dual intermediate crossers stressing linebackers and safeties.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 8, dy: 0 },
        { dx: 20, dy: 16 },
      ],
      wr2: [
        { dx: 8, dy: 0 },
        { dx: 20, dy: -16 },
      ],
      te: [
        { dx: 11, dy: 0 },
        { dx: 22, dy: -2 },
      ],
    },
  },
  {
    id: 'four_verts',
    name: 'Four Verticals',
    category: 'PASS',
    subCategory: 'DEEP_PASS',
    formation: 'Shotgun Trips',
    description: 'Stretch the secondary vertically down the sidelines and seams.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 14, dy: -1 },
        { dx: 34, dy: -1 },
      ],
      wr2: [
        { dx: 14, dy: 1 },
        { dx: 34, dy: 1 },
      ],
      te: [
        { dx: 10, dy: -3 },
        { dx: 26, dy: -3 },
      ],
    },
  },
  {
    id: 'sail_flood',
    name: 'Sail / Flood Right',
    category: 'PASS',
    subCategory: 'DEEP_PASS',
    formation: 'Shotgun Bunch',
    description: 'Three-level sideline flood attacking Cover 3 and Cover 2 zones.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 10, dy: 0 },
        { dx: 22, dy: -5 },
      ],
      wr2: [
        { dx: 12, dy: 0 },
        { dx: 28, dy: 2 },
      ],
      te: [
        { dx: 9, dy: 1 },
        { dx: 18, dy: 11 },
      ],
    },
  },
  {
    id: 'double_smash',
    name: 'Smash Corners',
    category: 'PASS',
    subCategory: 'DEEP_PASS',
    formation: 'Shotgun Spread',
    description: 'Corner routes over underneath hitches to punish Cover 2 corners.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 6, dy: 0 },
        { dx: 6, dy: 2 },
      ],
      wr2: [
        { dx: 10, dy: -2 },
        { dx: 22, dy: 5 },
      ],
      te: [
        { dx: 9, dy: -1 },
        { dx: 20, dy: -11 },
      ],
    },
  },
  {
    id: 'dagger_seam',
    name: 'Dagger & Seam',
    category: 'PASS',
    subCategory: 'DEEP_PASS',
    formation: 'Shotgun 5-Wide',
    description: 'Clear out the safety with a deep seam and rifle the dig underneath.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 14, dy: 0 },
        { dx: 15, dy: 16 },
      ],
      wr2: [
        { dx: 10, dy: 0 },
        { dx: 25, dy: -9 },
      ],
      te: [
        { dx: 12, dy: -2 },
        { dx: 28, dy: -2 },
      ],
    },
  },
  {
    id: 'hail_mary',
    name: 'Hail Mary Trips',
    category: 'PASS',
    subCategory: 'DEEP_PASS',
    formation: 'Shotgun Hail Mary',
    description: 'Send every receiver straight to the end zone for a desperation shot.',
    rbAction: 'BLOCK',
    routes: {
      wr1: [
        { dx: 18, dy: 2 },
        { dx: 42, dy: 6 },
      ],
      wr2: [
        { dx: 18, dy: -2 },
        { dx: 42, dy: -6 },
      ],
      te: [
        { dx: 18, dy: -1 },
        { dx: 40, dy: -1 },
      ],
    },
  },

  // ===================== SPECIAL TEAMS (2) =====================
  {
    id: 'field_goal',
    name: 'Field Goal',
    category: 'SPECIAL',
    subCategory: 'SPECIAL',
    formation: 'Special Teams',
    description: 'Attempt a 3-point field goal using the timing kick meter.',
    rbAction: 'BLOCK',
    routes: { wr1: [], wr2: [], te: [] },
  },
  {
    id: 'punt',
    name: 'Punt',
    category: 'SPECIAL',
    subCategory: 'SPECIAL',
    formation: 'Special Teams',
    description: 'Flip field position and pin the rival offense deep.',
    rbAction: 'BLOCK',
    routes: { wr1: [], wr2: [], te: [] },
  },
];

export const DEFENSIVE_PLAYBOOK: DefensivePlay[] = [
  // ===================== ZONE SCHEMES (5) =====================
  {
    id: 'cover_2',
    name: 'Cover 2 Zone',
    formation: '4-3 Base',
    style: 'ZONE',
    description: 'Balanced defense protecting deep halves and underneath flats.',
    rushers: 3,
    coverageDepth: 11,
  },
  {
    id: 'tampa_2',
    name: 'Tampa 2 Deep',
    formation: 'Nickel',
    style: 'ZONE',
    description: 'Drops middle defender deep to take away post and seam routes.',
    rushers: 3,
    coverageDepth: 14,
  },
  {
    id: 'cover_3_sky',
    name: 'Cover 3 Sky',
    formation: '4-3 Base',
    style: 'ZONE',
    description: 'Three deep zones with strong underneath run and flat support.',
    rushers: 3,
    coverageDepth: 14,
  },
  {
    id: 'cover_4_quarters',
    name: 'Cover 4 Drop',
    formation: 'Dime',
    style: 'ZONE',
    description: 'Quarters coverage locking down deep crossers and corner routes.',
    rushers: 2,
    coverageDepth: 16,
  },
  {
    id: 'cover_3',
    name: 'Prevent 3 Deep',
    formation: 'Prevent',
    style: 'ZONE',
    description: 'Maximum deep cushion to eliminate Hail Mary and deep shots.',
    rushers: 2,
    coverageDepth: 19,
  },

  // ===================== MAN SCHEMES (3) =====================
  {
    id: 'cover_1_robber',
    name: 'Cover 1 Robber',
    formation: 'Nickel',
    style: 'MAN',
    description: 'Tight man coverage with a single high safety lurking over the middle.',
    rushers: 3,
    coverageDepth: 10,
  },
  {
    id: 'cover_2_man',
    name: '2-Man Under',
    formation: 'Dime',
    style: 'MAN',
    description: 'Man-to-man trail coverage backed up by deep safety help.',
    rushers: 3,
    coverageDepth: 13,
  },
  {
    id: 'press_man',
    name: 'Press Man Lock',
    formation: '4-3 Base',
    style: 'MAN',
    description: 'Aggressive tight press coverage to disrupt quick slants and outs.',
    rushers: 3,
    coverageDepth: 7,
  },

  // ===================== BLITZ & GOAL LINE (4) =====================
  {
    id: 'zone_blitz',
    name: 'Nickel Fire Zone',
    formation: 'Nickel',
    style: 'BLITZ',
    description: 'Disguised 4-man zone blitz bringing heat with medium zone shell.',
    rushers: 4,
    coverageDepth: 9,
  },
  {
    id: 'edge_blitz',
    name: 'Edge Overload Blitz',
    formation: '3-4 Odd',
    style: 'BLITZ',
    description: 'Fast outside linebacker blitz aimed straight at the QB pocket.',
    rushers: 4,
    coverageDepth: 7,
  },
  {
    id: 'man_blitz',
    name: 'Cover 0 All-Out Blitz',
    formation: '4-3 Base',
    style: 'BLITZ',
    description: 'Send heavy pressure at the QB; huge sack upside, risky deep.',
    rushers: 4,
    coverageDepth: 5,
  },
  {
    id: 'goal_line',
    name: 'Goal Line Heavy',
    formation: 'Goal Line',
    style: 'GOALLINE',
    description: 'Stack the box tight to blow up inside dives and outside sweeps.',
    rushers: 4,
    coverageDepth: 4,
  },
];
