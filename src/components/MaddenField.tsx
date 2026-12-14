import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Gamepad2, Shield, Video, Volume2, VolumeX, Zap } from 'lucide-react';
import { DEFENSIVE_PLAYBOOK, OFFENSIVE_PLAYBOOK } from '../data/playbook';
import { POWER_EFFECT_MAP } from '../data/powerEffects';
import {
  ActivePowerEffect,
  DefensivePlay,
  Difficulty,
  EmpireUpgrades,
  MatchResult,
  MatchStats,
  NFLTeam,
  OffensivePlay,
  OffensiveSubCategory,
  QuarterLength,
  RoutePoint,
} from '../types/game';
import { soundEngine } from '../utils/soundEngine';
import { CameraMode3D, Stadium3DEngine } from '../utils/stadium3DEngine';
import { AndroidTouchControls } from './AndroidTouchControls';
import { BrandLogo } from './BrandLogo';
import { TeamCrest } from './TeamCrest';

interface MaddenFieldProps {
  playerTeam: NFLTeam;
  opponentTeam: NFLTeam;
  playerEffects?: ActivePowerEffect[];
  opponentEffects?: ActivePowerEffect[];
  targetTerritoryName: string;
  targetTerritoryId: string;
  isOpponentCapital: boolean;
  difficulty: Difficulty;
  quarterLength: QuarterLength;
  upgrades: EmpireUpgrades;
  onFinishMatch: (result: MatchResult) => void;
  onForfeit: () => void;
}

type FieldPhase =
  | 'PRE_SNAP'
  | 'LIVE'
  | 'PLAY_OVER'
  | 'PAT_CHOICE'
  | 'KICK_METER'
  | 'GAME_OVER';

interface FieldPlayer {
  id: string;
  side: 'OFF' | 'DEF';
  role: 'QB' | 'RB' | 'OL' | 'WR1' | 'WR2' | 'TE' | 'DL' | 'LB' | 'DB';
  jersey: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  route?: RoutePoint[];
  routeIdx: number;
  routeOriginX: number;
  routeOriginY: number;
  assignTargetId?: string;
  zoneX?: number;
  zoneY?: number;
  stunTimer: number;
  diveTimer: number;
  jukeTimer: number;
  spinTimer?: number;
  stiffArmTimer?: number;
  catchGraceTimer?: number;
  offDiveTimer?: number;
  slideTimer?: number;
  slideDirX?: number;
  slideDirY?: number;
  slideSprayAccum?: number;
  diveGroundHit?: boolean;
  hitStickTimer?: number;
  swatTimer?: number;
  scrambleDirY?: number;
  isUserControlled: boolean;
  receiverKey?: '1' | '2' | '3' | '4';
}

interface BallState {
  x: number;
  y: number;
  z: number; // height in yards for 3D arc visual
  carrierId: string | null;
  inAir: boolean;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetReceiverId: string | null;
  flightTime: number;
  elapsed: number;
  peakZ: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const FIELD_WIDTH = 53.3;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function formatYardLine(ballX: number): string {
  const yardFromOwn = Math.round(ballX - 10);
  if (yardFromOwn === 50) return '50';
  if (yardFromOwn < 50) return `OWN ${Math.max(1, yardFromOwn)}`;
  return `OPP ${Math.max(1, 100 - yardFromOwn)}`;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function getDownOrdinal(down: number): string {
  if (down === 1) return '1st';
  if (down === 2) return '2nd';
  if (down === 3) return '3rd';
  return '4th';
}

const PlayDiagramMini: React.FC<{ play: OffensivePlay }> = ({ play }) => {
  if (play.category === 'SPECIAL') {
    return (
      <svg viewBox="0 0 64 36" className="w-14 h-8 shrink-0">
        <rect x="1" y="1" width="62" height="34" rx="4" fill="#0F291E" stroke="#1E4D36" strokeWidth="1" />
        {play.id === 'field_goal' ? (
          <>
            <path d="M46 28 L46 18 M40 18 L52 18 M40 18 L40 7 M52 18 L52 7" stroke="#EAB308" strokeWidth="2" fill="none" />
            <path d="M12 24 Q28 8 46 12" stroke="#F8FAFC" strokeWidth="1.5" strokeDasharray="3 2" fill="none" />
          </>
        ) : (
          <path d="M10 26 Q32 4 54 22" stroke="#38BDF8" strokeWidth="1.8" strokeDasharray="3 2" fill="none" />
        )}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 36" className="w-14 h-8 shrink-0">
      <rect x="1" y="1" width="62" height="34" rx="4" fill="#0F291E" stroke="#1E4D36" strokeWidth="1" />
      <line x1="20" y1="2" x2="20" y2="34" stroke="#38BDF8" strokeWidth="1" opacity="0.45" />
      {/* O-Line dots */}
      <circle cx="19" cy="14" r="1.4" fill="#94A3B8" />
      <circle cx="19" cy="18" r="1.4" fill="#94A3B8" />
      <circle cx="19" cy="22" r="1.4" fill="#94A3B8" />
      {/* QB */}
      <circle cx="13" cy="18" r="1.6" fill="#F8FAFC" />
      {play.category === 'RUN' ? (
        <>
          <circle cx="9" cy="21" r="1.6" fill="#FACC15" />
          {play.rbAction === 'DIVE' && (
            <path d="M10 21 L22 18 L42 18" stroke="#FACC15" strokeWidth="2" fill="none" />
          )}
          {play.rbAction === 'SWEEP_TOP' && (
            <path d="M10 21 Q18 9 30 8 L48 8" stroke="#FACC15" strokeWidth="2" fill="none" />
          )}
          {play.rbAction === 'SWEEP_BOT' && (
            <path d="M10 21 Q18 28 30 29 L48 29" stroke="#FACC15" strokeWidth="2" fill="none" />
          )}
          {play.rbAction === 'OPTION' && (
            <path d="M13 18 Q22 28 34 28 L50 25" stroke="#FACC15" strokeWidth="2" fill="none" />
          )}
        </>
      ) : (
        <>
          {/* WR1 top route */}
          <path
            d={`M20 6 ${play.routes.wr1
              .map((pt) => `L${Math.min(60, 20 + pt.dx * 1.1)} ${clamp(6 + pt.dy * 0.7, 4, 32)}`)
              .join(' ')}`}
            stroke="#FACC15"
            strokeWidth="1.7"
            fill="none"
          />
          {/* WR2 bottom route */}
          <path
            d={`M20 30 ${play.routes.wr2
              .map((pt) => `L${Math.min(60, 20 + pt.dx * 1.1)} ${clamp(30 + pt.dy * 0.7, 4, 32)}`)
              .join(' ')}`}
            stroke="#38BDF8"
            strokeWidth="1.7"
            fill="none"
          />
          {/* TE middle route */}
          <path
            d={`M20 24 ${play.routes.te
              .map((pt) => `L${Math.min(60, 20 + pt.dx * 1.1)} ${clamp(24 + pt.dy * 0.7, 4, 32)}`)
              .join(' ')}`}
            stroke="#FB923C"
            strokeWidth="1.5"
            fill="none"
          />
        </>
      )}
    </svg>
  );
};

const DefPlayDiagramMini: React.FC<{ play: DefensivePlay }> = ({ play }) => {
  const isBlitz = play.style === 'BLITZ' || play.style === 'GOALLINE';
  const isMan = play.style === 'MAN';
  const deepX = clamp(32 + play.coverageDepth * 1.4, 38, 56);
  return (
    <svg viewBox="0 0 64 36" className="w-14 h-8 shrink-0">
      <rect x="1" y="1" width="62" height="34" rx="4" fill="#0F2132" stroke="#1E3A5F" strokeWidth="1" />
      <line x1="20" y1="2" x2="20" y2="34" stroke="#38BDF8" strokeWidth="1" opacity="0.4" />
      {/* D-Line rush arrows */}
      {[13, 18, 23].map((cy) => (
        <g key={cy}>
          <circle cx="23" cy={cy} r="1.4" fill="#F87171" />
          <line x1="22" y1={cy} x2="15" y2={cy} stroke="#EF4444" strokeWidth="1.2" />
        </g>
      ))}
      {isBlitz && (
        <>
          <circle cx="29" cy="11" r="1.5" fill="#F87171" />
          <path d="M29 11 L15 16" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="2 1" fill="none" />
          <circle cx="29" cy="25" r="1.5" fill="#F87171" />
          <path d="M29 25 L16 20" stroke="#EF4444" strokeWidth="1.4" strokeDasharray="2 1" fill="none" />
        </>
      )}
      {isMan ? (
        <>
          <path d="M27 7 L19 7 M27 29 L19 29 M31 20 L21 20" stroke="#FBBF24" strokeWidth="1.5" fill="none" />
          <ellipse cx={deepX} cy="18" rx="6" ry="9" fill="#38BDF8" opacity="0.24" stroke="#38BDF8" strokeWidth="1" />
        </>
      ) : (
        <>
          <ellipse cx={deepX} cy="10" rx="7" ry="5.5" fill="#38BDF8" opacity="0.25" stroke="#38BDF8" strokeWidth="1" />
          <ellipse cx={deepX} cy="26" rx="7" ry="5.5" fill="#38BDF8" opacity="0.25" stroke="#38BDF8" strokeWidth="1" />
          {play.coverageDepth >= 14 && (
            <ellipse cx={Math.min(57, deepX + 2)} cy="18" rx="5.5" ry="5" fill="#38BDF8" opacity="0.22" stroke="#38BDF8" strokeWidth="1" />
          )}
        </>
      )}
    </svg>
  );
};

const DEFAULT_OFF_PLAY =
  OFFENSIVE_PLAYBOOK.find((p) => p.id === 'quick_slants') ?? OFFENSIVE_PLAYBOOK[0];

export const MaddenField: React.FC<MaddenFieldProps> = ({
  playerTeam,
  opponentTeam,
  playerEffects = [],
  opponentEffects = [],
  targetTerritoryName,
  targetTerritoryId,
  isOpponentCapital,
  difficulty,
  quarterLength,
  upgrades,
  onFinishMatch,
  onForfeit,
}) => {
  const viewport3DRef = useRef<HTMLDivElement | null>(null);
  const engine3DRef = useRef<Stadium3DEngine | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const touchAxisRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchSprintRef = useRef<boolean>(false);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      navigator.userAgent.includes('FootballImperialismAndroid') ||
      window.location.search.includes('androidPreview=1') ||
      window.matchMedia('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0
    );
  });
  const [isQbWithBall, setIsQbWithBall] = useState<boolean>(false);
  const [cameraMode, setCameraMode] = useState<CameraMode3D>('BEHIND_QB');
  const cameraModeRef = useRef<CameraMode3D>('BEHIND_QB');

  const toggleCameraMode = useCallback(() => {
    soundEngine.playClick();
    const next: CameraMode3D = cameraModeRef.current === 'BEHIND_QB' ? 'BROADCAST' : 'BEHIND_QB';
    cameraModeRef.current = next;
    setCameraMode(next);
    engine3DRef.current?.setCameraMode(next);
  }, []);

  // Mount Three.js 3D Stadium Engine once per match
  useEffect(() => {
    const mount = viewport3DRef.current;
    if (!mount) return;
    const engine = new Stadium3DEngine(mount, playerTeam, opponentTeam);
    engine.setCameraMode(cameraModeRef.current);
    engine3DRef.current = engine;
    return () => {
      engine.dispose();
      engine3DRef.current = null;
    };
  }, [playerTeam, opponentTeam]);

  // Effective team ratings incorporating player empire upgrades
  const effPlayerOff = Math.min(99, playerTeam.offense + upgrades.offenseBoost);
  const effPlayerDef = Math.min(99, playerTeam.defense + upgrades.defenseBoost);
  const effPlayerSpd = Math.min(99, playerTeam.speed + upgrades.speedBoost);

  const diffModifier = difficulty === 'ROOKIE' ? -9 : difficulty === 'ALL_MADDEN' ? 2 : -4;
  const effOppOff = clamp(opponentTeam.offense + diffModifier, 66, 97);
  const effOppDef = clamp(opponentTeam.defense + diffModifier, 66, 97);
  const effOppSpd = clamp(opponentTeam.speed + Math.round(diffModifier * 0.65), 66, 97);

  // React UI HUD State
  const [phase, setPhase] = useState<FieldPhase>('PRE_SNAP');
  const [possession, setPossession] = useState<'PLAYER' | 'OPPONENT'>('PLAYER');
  const [quarter, setQuarter] = useState<number>(1);
  const [clock, setClock] = useState<number>(quarterLength);
  const [down, setDown] = useState<number>(1);
  const [ballX, setBallX] = useState<number>(35); // Start at OWN 25 (x=35)
  const [firstDownX, setFirstDownX] = useState<number>(45);
  const [playerScore, setPlayerScore] = useState<number>(0);
  const [opponentScore, setOpponentScore] = useState<number>(0);
  const [selectedOffPlay, setSelectedOffPlay] = useState<OffensivePlay>(DEFAULT_OFF_PLAY);
  const [selectedDefPlay, setSelectedDefPlay] = useState<DefensivePlay>(DEFENSIVE_PLAYBOOK[0]);
  const [offPlayFilter, setOffPlayFilter] = useState<'ALL' | OffensiveSubCategory>('ALL');
  const [defPlayFilter, setDefPlayFilter] = useState<'ALL' | 'ZONE' | 'MAN' | 'BLITZ'>('ALL');
  const [simDefenseMode, setSimDefenseMode] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ title: string; subtitle: string; accent: string } | null>(null);
  const [muted, setMuted] = useState<boolean>(soundEngine.isMuted());
  const [isTwoPointTry, setIsTwoPointTry] = useState<boolean>(false);
  const [kickIsPAT, setKickIsPAT] = useState<boolean>(false);
  const [kickNeedle, setKickNeedle] = useState<number>(0.5);
  const [kickWind, setKickWind] = useState<number>(() => Math.round((Math.random() * 10 - 5) * 10) / 10);
  const [jukeReadyPct, setJukeReadyPct] = useState<number>(100);
  const [staminaPct, setStaminaPct] = useState<number>(100);
  const [isIntReturnActive, setIsIntReturnActive] = useState<boolean>(false);
  const [showSimMenu, setShowSimMenu] = useState<boolean>(false);

  // Match Box Score stats ref
  const statsRef = useRef<MatchStats>({
    playerScore: 0,
    opponentScore: 0,
    playerPassYards: 0,
    playerRushYards: 0,
    opponentTotalYards: 0,
    playerTurnovers: 0,
    opponentTurnovers: 0,
    quarterScores: { player: [0, 0, 0, 0], opponent: [0, 0, 0, 0] },
  });

  // Simulation mutable state ref (60fps loop reads/writes directly with zero React re-render overhead)
  const simRef = useRef<{
    phase: FieldPhase;
    possession: 'PLAYER' | 'OPPONENT';
    quarter: number;
    clock: number;
    down: number;
    losX: number;
    firstDownX: number;
    players: FieldPlayer[];
    ball: BallState;
    particles: Particle[];
    camX: number;
    playElapsed: number;
    handoffTimer: number;
    activeOffPlay: OffensivePlay;
    activeDefPlay: DefensivePlay;
    cpuThrowTimer: number;
    cpuThrown: boolean;
    wasPassPlay: boolean;
    jukeCooldown: number;
    spinCooldown: number;
    stiffArmCooldown: number;
    pumpFakeCooldown: number;
    stamina: number;
    isTwoPoint: boolean;
    kickDir: number;
    kickPos: number;
    bannerTimer: number;
    playerScore: number;
    opponentScore: number;
    isIntReturn: boolean;
    intStartX: number;
    intInterceptorJersey: number;
  }>({
    phase: 'PRE_SNAP',
    possession: 'PLAYER',
    quarter: 1,
    clock: quarterLength,
    down: 1,
    losX: 35,
    firstDownX: 45,
    players: [],
    ball: {
      x: 35,
      y: FIELD_WIDTH / 2,
      z: 0,
      carrierId: 'off_qb',
      inAir: false,
      startX: 35,
      startY: FIELD_WIDTH / 2,
      targetX: 35,
      targetY: FIELD_WIDTH / 2,
      targetReceiverId: null,
      flightTime: 0.6,
      elapsed: 0,
      peakZ: 3,
    },
    particles: [],
    camX: 20,
    playElapsed: 0,
    handoffTimer: 0,
    activeOffPlay: DEFAULT_OFF_PLAY,
    activeDefPlay: DEFENSIVE_PLAYBOOK[0],
    cpuThrowTimer: 1.8,
    cpuThrown: false,
    wasPassPlay: false,
    jukeCooldown: 0,
    spinCooldown: 0,
    stiffArmCooldown: 0,
    pumpFakeCooldown: 0,
    stamina: 100,
    isTwoPoint: false,
    kickDir: 1,
    kickPos: 0.15,
    bannerTimer: 0,
    playerScore: 0,
    opponentScore: 0,
    isIntReturn: false,
    intStartX: 50,
    intInterceptorJersey: 21,
  });

  const showBanner = useCallback((title: string, subtitle: string, accent = '#EAB308', duration = 1.9) => {
    setBanner({ title, subtitle, accent });
    simRef.current.bannerTimer = duration;
  }, []);

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 14) => {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 2.5 + Math.random() * 6.5;
      simRef.current.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.75,
        color,
        size: 2.5 + Math.random() * 2.5,
      });
    }
  }, []);

  // Build formation players on the line of scrimmage
  const setupFormation = useCallback(
    (
      losX: number,
      poss: 'PLAYER' | 'OPPONENT',
      offPlay: OffensivePlay,
      defPlay: DefensivePlay
    ) => {
      const isPlayerOff = poss === 'PLAYER';
      const offSpdBase = isPlayerOff ? effPlayerSpd : effOppSpd;
      const defSpdBase = isPlayerOff ? effOppSpd : effPlayerSpd;
      const offRat = isPlayerOff ? effPlayerOff : effOppOff;
      const defRat = isPlayerOff ? effOppDef : effPlayerDef;

      // Speed in yards/sec: realistic arcade-Madden speed (~7.2 - 9.4 yds/sec)
      const calcSpeed = (base: number, bonus: number) => 6.4 + ((base - 70) / 30) * 2.1 + bonus;

      const midY = FIELD_WIDTH / 2;
      const players: FieldPlayer[] = [];

      const offTeamObj = isPlayerOff ? playerTeam : opponentTeam;
      const defTeamObj = isPlayerOff ? opponentTeam : playerTeam;
      const findJersey = (team: NFLTeam, pos: string, idx: number, fallback: number) => {
        const matches = team.roster.filter((r) => r.position === pos);
        return matches[idx]?.jersey ?? fallback;
      };

      // OFFENSE (8 players)
      const qbX = Math.max(2, losX - (offPlay.category === 'PASS' || offPlay.rbAction === 'OPTION' ? 4.8 : 2.6));
      players.push({
        id: 'off_qb',
        side: 'OFF',
        role: 'QB',
        jersey: findJersey(offTeamObj, 'QB', 0, 12),
        x: qbX,
        y: midY,
        vx: 0,
        vy: 0,
        speed: calcSpeed(offSpdBase, offPlay.rbAction === 'OPTION' ? 0.5 : -0.35),
        routeIdx: 0,
        routeOriginX: qbX,
        routeOriginY: midY,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: isPlayerOff,
      });

      const rbX = Math.max(1.5, qbX - 2.6);
      const rbY = offPlay.category === 'PASS' ? midY + 3.4 : midY;
      players.push({
        id: 'off_rb',
        side: 'OFF',
        role: 'RB',
        jersey: findJersey(offTeamObj, 'RB', 0, 24),
        x: rbX,
        y: rbY,
        vx: 0,
        vy: 0,
        speed: calcSpeed(offSpdBase, 0.75),
        route:
          offPlay.rbAction === 'SCREEN'
            ? [
                { dx: 2, dy: 9 },
                { dx: 12, dy: 13 },
              ]
            : offPlay.category === 'PASS'
              ? [
                  { dx: 4, dy: 6 },
                  { dx: 9, dy: 10 },
                ]
              : undefined,
        routeIdx: 0,
        routeOriginX: rbX,
        routeOriginY: rbY,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: false,
        receiverKey: offPlay.category === 'PASS' ? '4' : undefined,
      });

      // 3 Offensive Linemen
      [-3.1, 0, 3.1].forEach((dy, i) => {
        players.push({
          id: `off_ol_${i}`,
          side: 'OFF',
          role: 'OL',
          jersey: i === 1 ? findJersey(offTeamObj, 'OL', 0, 72) : 70 + i * 2,
          x: losX - 0.85,
          y: midY + dy,
          vx: 0,
          vy: 0,
          speed: calcSpeed(offRat, -1.6),
          routeIdx: 0,
          routeOriginX: losX - 0.85,
          routeOriginY: midY + dy,
          stunTimer: 0,
          diveTimer: 0,
          jukeTimer: 0,
          isUserControlled: false,
        });
      });

      // WR1 (Top), WR2 (Bottom), TE (Slot)
      const wr1Y = 8.5;
      const wr2Y = FIELD_WIDTH - 8.5;
      const teY = midY + 7.2;

      players.push({
        id: 'off_wr1',
        side: 'OFF',
        role: 'WR1',
        jersey: findJersey(offTeamObj, 'WR', 0, 11),
        x: losX - 0.9,
        y: wr1Y,
        vx: 0,
        vy: 0,
        speed: calcSpeed(offSpdBase, 0.95),
        route: offPlay.routes.wr1,
        routeIdx: 0,
        routeOriginX: losX - 0.9,
        routeOriginY: wr1Y,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: false,
        receiverKey: '1',
      });

      players.push({
        id: 'off_wr2',
        side: 'OFF',
        role: 'WR2',
        jersey: findJersey(offTeamObj, 'WR', 1, 88),
        x: losX - 0.9,
        y: wr2Y,
        vx: 0,
        vy: 0,
        speed: calcSpeed(offSpdBase, 0.85),
        route: offPlay.routes.wr2,
        routeIdx: 0,
        routeOriginX: losX - 0.9,
        routeOriginY: wr2Y,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: false,
        receiverKey: '2',
      });

      players.push({
        id: 'off_te',
        side: 'OFF',
        role: 'TE',
        jersey: findJersey(offTeamObj, 'TE', 0, 85),
        x: losX - 1.1,
        y: teY,
        vx: 0,
        vy: 0,
        speed: calcSpeed(offSpdBase, 0.35),
        route: offPlay.routes.te,
        routeIdx: 0,
        routeOriginX: losX - 1.1,
        routeOriginY: teY,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: false,
        receiverKey: '3',
      });

      // DEFENSE (8 players)
      const dlStarJersey = defTeamObj.roster.find((r) => r.position === 'EDGE' || r.position === 'DT')?.jersey ?? 95;
      [-3.2, 0, 3.2].forEach((dy, i) => {
        players.push({
          id: `def_dl_${i}`,
          side: 'DEF',
          role: 'DL',
          jersey: i === 1 ? dlStarJersey : 91 + i * 3,
          x: Math.min(117, losX + 1.1),
          y: midY + dy,
          vx: 0,
          vy: 0,
          speed: calcSpeed(defRat, -1.15),
          routeIdx: 0,
          routeOriginX: losX + 1.1,
          routeOriginY: midY + dy,
          stunTimer: 0,
          diveTimer: 0,
          jukeTimer: 0,
          isUserControlled: false,
        });
      });

      // 2 Linebackers (LB0 is user-controlled when player is on Defense!)
      const lbDepth = defPlay.style === 'GOALLINE' ? 3.2 : defPlay.style === 'BLITZ' ? 3.8 : 5.2;
      players.push({
        id: 'def_lb_0',
        side: 'DEF',
        role: 'LB',
        jersey: findJersey(defTeamObj, 'LB', 0, 54),
        x: Math.min(117, losX + lbDepth),
        y: midY - 4.2,
        vx: 0,
        vy: 0,
        speed: calcSpeed(defSpdBase, isPlayerOff ? 0.1 : 0.65),
        zoneX: Math.min(115, losX + defPlay.coverageDepth * 0.65),
        zoneY: midY - 6,
        routeIdx: 0,
        routeOriginX: losX + lbDepth,
        routeOriginY: midY - 4.2,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: !isPlayerOff,
      });

      players.push({
        id: 'def_lb_1',
        side: 'DEF',
        role: 'LB',
        jersey: 58,
        x: Math.min(117, losX + lbDepth),
        y: midY + 5.8,
        vx: 0,
        vy: 0,
        speed: calcSpeed(defSpdBase, 0.15),
        assignTargetId: defPlay.style === 'BLITZ' ? undefined : 'off_te',
        zoneX: Math.min(115, losX + defPlay.coverageDepth * 0.65),
        zoneY: midY + 7,
        routeIdx: 0,
        routeOriginX: losX + lbDepth,
        routeOriginY: midY + 5.8,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: false,
      });

      // 3 Defensive Backs (CB1 on WR1, CB2 on WR2, Free Safety deep)
      const cbDepth =
        defPlay.style === 'GOALLINE'
          ? 3.5
          : defPlay.style === 'BLITZ'
            ? 4.5
            : defPlay.style === 'MAN'
              ? 4.6
              : Math.min(9.5, Math.max(5.5, defPlay.coverageDepth * 0.55));
      players.push({
        id: 'def_db_1',
        side: 'DEF',
        role: 'DB',
        jersey: 21,
        x: Math.min(117, losX + cbDepth),
        y: wr1Y + 1,
        vx: 0,
        vy: 0,
        speed: calcSpeed(defSpdBase, 0.65),
        assignTargetId: 'off_wr1',
        zoneX: Math.min(116, losX + defPlay.coverageDepth),
        zoneY: wr1Y + 2,
        routeIdx: 0,
        routeOriginX: losX + cbDepth,
        routeOriginY: wr1Y + 1,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: false,
      });

      players.push({
        id: 'def_db_2',
        side: 'DEF',
        role: 'DB',
        jersey: 23,
        x: Math.min(117, losX + cbDepth),
        y: wr2Y - 1,
        vx: 0,
        vy: 0,
        speed: calcSpeed(defSpdBase, 0.6),
        assignTargetId: 'off_wr2',
        zoneX: Math.min(116, losX + defPlay.coverageDepth),
        zoneY: wr2Y - 2,
        routeIdx: 0,
        routeOriginX: losX + cbDepth,
        routeOriginY: wr2Y - 1,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: false,
      });

      const fsDepth = defPlay.style === 'GOALLINE' ? 6.5 : Math.max(11, defPlay.coverageDepth);
      players.push({
        id: 'def_db_fs',
        side: 'DEF',
        role: 'DB',
        jersey: 32,
        x: Math.min(118, losX + fsDepth),
        y: midY,
        vx: 0,
        vy: 0,
        speed: calcSpeed(defSpdBase, 0.5),
        zoneX: Math.min(116, losX + fsDepth + 3),
        zoneY: midY,
        routeIdx: 0,
        routeOriginX: losX + fsDepth,
        routeOriginY: midY,
        stunTimer: 0,
        diveTimer: 0,
        jukeTimer: 0,
        isUserControlled: false,
      });

      simRef.current.players = players;
      simRef.current.ball = {
        x: qbX,
        y: midY,
        z: 0,
        carrierId: 'off_qb',
        inAir: false,
        startX: qbX,
        startY: midY,
        targetX: qbX,
        targetY: midY,
        targetReceiverId: null,
        flightTime: 0.6,
        elapsed: 0,
        peakZ: 3,
      };
      simRef.current.playElapsed = 0;
      simRef.current.handoffTimer = offPlay.category === 'RUN' && offPlay.rbAction !== 'OPTION' ? 0.22 : 0;
      simRef.current.cpuThrowTimer = 1.65 + Math.random() * 1.15;
      simRef.current.cpuThrown = false;
      simRef.current.wasPassPlay = offPlay.category === 'PASS';
      simRef.current.jukeCooldown = 0;
      simRef.current.spinCooldown = 0;
      simRef.current.stiffArmCooldown = 0;
      simRef.current.pumpFakeCooldown = 0;
      simRef.current.stamina = 100;
      simRef.current.camX = losX;
      simRef.current.isIntReturn = false;
      simRef.current.intStartX = losX;
      setIsIntReturnActive(false);
    },
    [effOppDef, effOppOff, effOppSpd, effPlayerDef, effPlayerOff, effPlayerSpd]
  );

  // Initialize opening play formation
  useEffect(() => {
    setupFormation(35, 'PLAYER', DEFAULT_OFF_PLAY, DEFENSIVE_PLAYBOOK[0]);
  }, [setupFormation]);

  // Complete match helper
  const finishGame = useCallback(() => {
    const s = simRef.current;
    s.phase = 'GAME_OVER';
    setPhase('GAME_OVER');
    soundEngine.playWhistle();

    const won = s.playerScore > s.opponentScore;
    const margin = s.playerScore - s.opponentScore;
    const bonusAnnexations = 0;
    const warChestEarned = won ? 120 + Math.max(0, margin) * 6 + (isOpponentCapital ? 80 : 0) : 45;

    statsRef.current.playerScore = s.playerScore;
    statsRef.current.opponentScore = s.opponentScore;

    showBanner(
      won ? 'FINAL — VICTORY!' : 'FINAL — DEFEAT',
      `${playerTeam.abbr} ${s.playerScore} · ${opponentTeam.abbr} ${s.opponentScore}`,
      won ? '#10B981' : '#EF4444',
      99
    );

    // Store result for the user's "Return to War Map" button
    finalResultRef.current = {
      won,
      targetTerritoryId,
      defenderTeamId: opponentTeam.id,
      stats: { ...statsRef.current },
      simulated: false,
      bonusAnnexations,
      warChestEarned,
    };
  }, [isOpponentCapital, opponentTeam.abbr, opponentTeam.id, playerTeam.abbr, showBanner, targetTerritoryId]);

  const finalResultRef = useRef<MatchResult | null>(null);

  const addScore = useCallback((who: 'PLAYER' | 'OPPONENT', pts: number) => {
    const s = simRef.current;
    const qIdx = Math.min(3, Math.max(0, s.quarter - 1));
    if (who === 'PLAYER') {
      s.playerScore += pts;
      setPlayerScore(s.playerScore);
      statsRef.current.playerScore = s.playerScore;
      statsRef.current.quarterScores.player[qIdx] += pts;
    } else {
      s.opponentScore += pts;
      setOpponentScore(s.opponentScore);
      statsRef.current.opponentScore = s.opponentScore;
      statsRef.current.quarterScores.opponent[qIdx] += pts;
    }
  }, []);

  const pickCpuOffensivePlay = useCallback((currDown: number, yardsToGo: number, currBallX: number): OffensivePlay => {
    if (currDown === 4) {
      if (currBallX >= 72) return OFFENSIVE_PLAYBOOK.find((p) => p.id === 'field_goal')!;
      if (currBallX < 62) return OFFENSIVE_PLAYBOOK.find((p) => p.id === 'punt')!;
    }
    const passPlays = OFFENSIVE_PLAYBOOK.filter((p) => p.category === 'PASS');
    const runPlays = OFFENSIVE_PLAYBOOK.filter((p) => p.category === 'RUN');
    const passChance = yardsToGo >= 7 ? 0.72 : yardsToGo <= 3 ? 0.35 : 0.55;
    const pool = Math.random() < passChance ? passPlays : runPlays;
    return pool[Math.floor(Math.random() * pool.length)];
  }, []);

  const pickCpuDefensivePlay = useCallback((currDown: number, yardsToGo: number, currBallX: number): DefensivePlay => {
    if (currBallX >= 102) {
      return DEFENSIVE_PLAYBOOK.find((p) => p.style === 'GOALLINE') ?? DEFENSIVE_PLAYBOOK[0];
    }
    if (currDown >= 3 && yardsToGo >= 8) {
      const deepZones = DEFENSIVE_PLAYBOOK.filter((p) => p.style === 'ZONE' && p.coverageDepth >= 14);
      if (deepZones.length > 0) return deepZones[Math.floor(Math.random() * deepZones.length)];
    }
    const standard = DEFENSIVE_PLAYBOOK.filter((p) => p.style !== 'GOALLINE');
    return standard[Math.floor(Math.random() * standard.length)] ?? DEFENSIVE_PLAYBOOK[0];
  }, []);

  // Advance to next play or quarter check
  const prepareNextSnap = useCallback(
    (
      nextPoss: 'PLAYER' | 'OPPONENT',
      nextLosX: number,
      nextDown: number,
      nextFirstDownX: number,
      twoPoint = false
    ) => {
      const s = simRef.current;
      if (s.phase === 'GAME_OVER') return;

      // Check Overtime sudden death end
      if (s.quarter >= 5 && s.playerScore !== s.opponentScore && !twoPoint) {
        finishGame();
        return;
      }

      // Check Quarter expiry
      if (s.clock <= 0 && !twoPoint) {
        if (s.quarter < 4) {
          s.quarter += 1;
          s.clock = quarterLength;
          setQuarter(s.quarter);
          setClock(quarterLength);
          showBanner(`END OF Q${s.quarter - 1}`, `Starting Quarter ${s.quarter}`, '#38BDF8', 1.6);
        } else if (s.playerScore === s.opponentScore) {
          s.quarter = 5;
          s.clock = quarterLength;
          setQuarter(5);
          setClock(quarterLength);
          showBanner('OVERTIME!', 'Next score wins the territory', '#EAB308', 2.2);
        } else {
          finishGame();
          return;
        }
      }

      const clampedLos = clamp(nextLosX, 11, 109);
      const clampedFirst = Math.min(110, nextFirstDownX);

      s.possession = nextPoss;
      s.losX = clampedLos;
      s.down = nextDown;
      s.firstDownX = clampedFirst;
      s.isTwoPoint = twoPoint;
      s.phase = 'PRE_SNAP';

      setPossession(nextPoss);
      setBallX(clampedLos);
      setDown(nextDown);
      setFirstDownX(clampedFirst);
      setIsTwoPointTry(twoPoint);
      setPhase('PRE_SNAP');

      const offPlay =
        nextPoss === 'PLAYER'
          ? selectedOffPlay.category === 'SPECIAL' && nextDown < 4
            ? DEFAULT_OFF_PLAY
            : selectedOffPlay
          : pickCpuOffensivePlay(nextDown, clampedFirst - clampedLos, clampedLos);

      const defPlay =
        nextPoss === 'PLAYER'
          ? pickCpuDefensivePlay(nextDown, clampedFirst - clampedLos, clampedLos)
          : selectedDefPlay;

      s.activeOffPlay = offPlay;
      s.activeDefPlay = defPlay;

      if (nextPoss === 'PLAYER' && selectedOffPlay.category === 'SPECIAL' && nextDown < 4) {
        setSelectedOffPlay(offPlay);
      }

      setupFormation(clampedLos, nextPoss, offPlay, defPlay);
    },
    [
      finishGame,
      pickCpuDefensivePlay,
      pickCpuOffensivePlay,
      quarterLength,
      selectedDefPlay,
      selectedOffPlay,
      setupFormation,
      showBanner,
    ]
  );

  // Instant Sim CPU Drive (when player toggles Sim Defense or clicks Sim Drive)
  const simulateOpponentDrive = useCallback(() => {
    const s = simRef.current;
    if (s.phase === 'GAME_OVER') return;
    soundEngine.playClick();

    // Realistic drive simulation weighted by opponent OFF vs player DEF
    const ratingDiff = effOppOff - effPlayerDef;
    const roll = Math.random() * 100 + ratingDiff * 1.15;
    const yardsGained = Math.round(14 + Math.random() * 58);
    statsRef.current.opponentTotalYards += yardsGained;

    // Drain 18-32s of clock
    const elapsed = Math.min(s.clock, 16 + Math.floor(Math.random() * 18));
    s.clock = Math.max(0, s.clock - elapsed);
    setClock(s.clock);

    if (roll > 79) {
      // Opponent TD + PAT
      const tdPts = Math.random() < 0.94 ? 7 : 6;
      addScore('OPPONENT', tdPts);
      soundEngine.playTurnover();
      showBanner(
        `${opponentTeam.abbr} TOUCHDOWN`,
        `${opponentTeam.stars.qb} leads a ${yardsGained}-yd scoring drive (+${tdPts})`,
        opponentTeam.primaryColor,
        2.1
      );
      setTimeout(() => {
        prepareNextSnap('PLAYER', 35, 1, 45);
      }, 1350);
    } else if (roll > 58) {
      // Opponent FG
      addScore('OPPONENT', 3);
      soundEngine.playKick();
      showBanner(
        `${opponentTeam.abbr} FIELD GOAL`,
        `Defense bends in the red zone — 3 points allowed`,
        '#F59E0B',
        1.9
      );
      setTimeout(() => {
        prepareNextSnap('PLAYER', 35, 1, 45);
      }, 1250);
    } else if (roll < 10) {
      // Turnover! Player Defense forces INT/Fumble
      statsRef.current.opponentTurnovers += 1;
      soundEngine.playFirstDown();
      showBanner(
        'INTERCEPTION!',
        `${playerTeam.stars.def} intercepts ${opponentTeam.stars.qb}!`,
        '#10B981',
        2.0
      );
      setTimeout(() => {
        prepareNextSnap('PLAYER', 55, 1, 65);
      }, 1300);
    } else {
      // Forced Punt!
      soundEngine.playWhistle();
      const startField = clamp(25 + Math.floor(Math.random() * 24), 22, 50);
      showBanner(
        'THREE & OUT — PUNT',
        `${playerTeam.name} defense forces a stop! Ball at ${formatYardLine(startField)}`,
        '#38BDF8',
        1.8
      );
      setTimeout(() => {
        prepareNextSnap('PLAYER', startField, 1, startField + 10);
      }, 1200);
    }
  }, [addScore, effOppOff, effPlayerDef, opponentTeam, playerTeam, prepareNextSnap, showBanner]);

  // Madden SuperSim: Sim Next Drive, Sim Current Quarter, or Sim to End of Game
  const runSuperSim = useCallback(
    (mode: 'DRIVE' | 'QUARTER' | 'END') => {
      const s = simRef.current;
      if (s.phase === 'GAME_OVER') return;
      soundEngine.playClick();
      setShowSimMenu(false);

      // If sitting on PAT_CHOICE / KICK_METER, resolve pending PAT cleanly first
      if (s.phase === 'PAT_CHOICE' || (s.phase === 'KICK_METER' && kickIsPAT)) {
        if (Math.random() < 0.94) {
          addScore('PLAYER', 1);
        }
        s.possession = 'OPPONENT';
        s.losX = 35;
        s.down = 1;
        s.firstDownX = 45;
      } else if (s.isTwoPoint) {
        if (Math.random() < 0.48) {
          addScore(s.possession, 2);
        }
        s.isTwoPoint = false;
        s.possession = s.possession === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
        s.losX = 35;
        s.down = 1;
        s.firstDownX = 45;
      }

      const startQuarter = s.quarter;
      let currPoss: 'PLAYER' | 'OPPONENT' = s.possession;
      let nextLos = clamp(s.losX, 20, 85);
      let lastHeadline = '';
      let drivesRun = 0;

      // Drive clock drain scales naturally to selected quarterLength
      const minDriveTime = Math.max(12, Math.round(quarterLength * 0.22));
      const maxDriveTime = Math.max(22, Math.round(quarterLength * 0.42));

      while (drivesRun < 60) {
        drivesRun += 1;

        const isPlayerDrive = currPoss === 'PLAYER';
        const offRat = isPlayerDrive ? effPlayerOff : effOppOff;
        const defRat = isPlayerDrive ? effOppDef : effPlayerDef;
        const ratingDiff = offRat - defRat;

        // Drain realistic drive clock
        const driveSecs = minDriveTime + Math.floor(Math.random() * (maxDriveTime - minDriveTime + 1));
        s.clock = Math.max(0, s.clock - driveSecs);

        const roll = Math.random() * 100 + ratingDiff * 1.15;
        const driveYds = Math.round(14 + Math.random() * 58);

        if (isPlayerDrive) {
          const passShare = 0.55 + Math.random() * 0.2;
          statsRef.current.playerPassYards += Math.round(driveYds * passShare);
          statsRef.current.playerRushYards += Math.round(driveYds * (1 - passShare));
        } else {
          statsRef.current.opponentTotalYards += driveYds;
        }

        if (roll > 76) {
          // Touchdown + PAT
          const patGood = Math.random() < 0.94;
          const pts = patGood ? 7 : 6;
          addScore(currPoss, pts);
          lastHeadline = `${isPlayerDrive ? playerTeam.abbr : opponentTeam.abbr} scores TD (+${pts})`;
          nextLos = 35;
        } else if (roll > 56) {
          // Field Goal
          addScore(currPoss, 3);
          lastHeadline = `${isPlayerDrive ? playerTeam.abbr : opponentTeam.abbr} hits Field Goal (+3)`;
          nextLos = 35;
        } else if (roll < 11) {
          // Turnover
          if (isPlayerDrive) {
            statsRef.current.playerTurnovers += 1;
          } else {
            statsRef.current.opponentTurnovers += 1;
          }
          lastHeadline = `${isPlayerDrive ? opponentTeam.abbr : playerTeam.abbr} forces a turnover!`;
          nextLos = clamp(40 + Math.floor(Math.random() * 35), 25, 78);
        } else {
          // Punt
          lastHeadline = `${isPlayerDrive ? playerTeam.abbr : opponentTeam.abbr} forced to punt`;
          nextLos = clamp(24 + Math.floor(Math.random() * 24), 20, 48);
        }

        // Flip possession for next drive
        currPoss = isPlayerDrive ? 'OPPONENT' : 'PLAYER';

        // Sudden-death Overtime check
        if (s.quarter >= 5 && s.playerScore !== s.opponentScore) {
          setClock(s.clock);
          setQuarter(s.quarter);
          finishGame();
          return;
        }

        // Quarter expiry check
        if (s.clock <= 0) {
          if (s.quarter < 4) {
            s.quarter += 1;
            s.clock = quarterLength;
          } else if (s.playerScore === s.opponentScore) {
            s.quarter = 5;
            s.clock = quarterLength;
          } else {
            setClock(0);
            setQuarter(s.quarter);
            finishGame();
            return;
          }
        }

        if (mode === 'DRIVE') break;
        if (mode === 'QUARTER' && s.quarter !== startQuarter) break;
      }

      // Sync UI & drop user cleanly onto the live 3D field for the next snap!
      setQuarter(s.quarter);
      setClock(s.clock);
      showBanner(
        mode === 'QUARTER' ? `SIMMED TO ${s.quarter <= 4 ? `Q${s.quarter}` : 'OT'}` : 'DRIVE SIMULATED',
        lastHeadline || `${playerTeam.abbr} ${s.playerScore} – ${opponentTeam.abbr} ${s.opponentScore}`,
        '#38BDF8',
        1.8
      );
      prepareNextSnap(currPoss, nextLos, 1, nextLos + 10, false);
    },
    [
      addScore,
      effOppDef,
      effOppOff,
      effPlayerDef,
      effPlayerOff,
      finishGame,
      kickIsPAT,
      opponentTeam.abbr,
      playerTeam.abbr,
      prepareNextSnap,
      quarterLength,
      showBanner,
    ]
  );

  // Trigger automatic simulated defense if toggle is on and possession switches to Opponent
  useEffect(() => {
    if (phase === 'PRE_SNAP' && possession === 'OPPONENT' && simDefenseMode && !showSimMenu) {
      const t = setTimeout(() => {
        simulateOpponentDrive();
      }, 450);
      return () => clearTimeout(t);
    }
  }, [phase, possession, showSimMenu, simDefenseMode, simulateOpponentDrive]);

  // Resolve end of a live play
  const resolvePlay = useCallback(
    (
      outcome:
        | 'TACKLE'
        | 'OUT_OF_BOUNDS'
        | 'INCOMPLETE'
        | 'TOUCHDOWN'
        | 'INTERCEPTION'
        | 'PICK_SIX'
        | 'SACK'
        | 'SAFETY',
      spotX: number,
      detailText?: string
    ) => {
      const s = simRef.current;
      if (s.phase !== 'LIVE') return;
      s.phase = 'PLAY_OVER';
      setPhase('PLAY_OVER');

      const offSide = s.possession;
      const defSide: 'PLAYER' | 'OPPONENT' = offSide === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
      const yardsGained = Math.round(spotX - s.losX);
      const wasIntReturn = s.isIntReturn;

      // Record offensive stats
      if (offSide === 'PLAYER' && !s.isTwoPoint) {
        if (outcome !== 'INCOMPLETE' && outcome !== 'INTERCEPTION' && outcome !== 'PICK_SIX') {
          if (s.wasPassPlay && outcome !== 'SACK') {
            statsRef.current.playerPassYards += yardsGained;
          } else {
            statsRef.current.playerRushYards += yardsGained;
          }
        }
      } else if (offSide === 'OPPONENT' && outcome !== 'INCOMPLETE' && outcome !== 'INTERCEPTION' && outcome !== 'PICK_SIX') {
        statsRef.current.opponentTotalYards += Math.max(0, yardsGained);
      }

      // Handle 2-Point Conversion resolution (including defensive Pick-2!)
      if (s.isTwoPoint) {
        if (outcome === 'TOUCHDOWN') {
          addScore(offSide, 2);
          soundEngine.playTouchdown();
          showBanner('2-PT CONVERSION GOOD!', `${offSide === 'PLAYER' ? playerTeam.abbr : opponentTeam.abbr} adds 2 points`, '#10B981', 1.8);
        } else if (outcome === 'PICK_SIX') {
          addScore(defSide, 2);
          soundEngine.playTouchdown();
          engine3DRef.current?.triggerCrowdCheer(2.6);
          showBanner('DEFENSIVE PICK-2!', `${defSide === 'PLAYER' ? playerTeam.abbr : opponentTeam.abbr} returns the interception for 2!`, '#10B981', 2.0);
        } else {
          soundEngine.playWhistle();
          showBanner('2-PT FAILED', 'Defense denies the conversion', '#EF4444', 1.7);
        }
        setTimeout(() => {
          prepareNextSnap(defSide, 35, 1, 45, false);
        }, 1450);
        return;
      }

      // Handle Pick-6 Interception Return Touchdown!
      if (outcome === 'PICK_SIX') {
        if (offSide === 'PLAYER') {
          statsRef.current.playerTurnovers += 1;
        } else {
          statsRef.current.opponentTurnovers += 1;
        }
        const retYds = Math.max(1, Math.round(s.intStartX - 10));
        addScore(defSide, 6);
        soundEngine.playTouchdown();
        engine3DRef.current?.triggerCrowdCheer(3.0);
        spawnBurst(8, s.ball.y, '#EAB308', 28);
        if (defSide === 'PLAYER') {
          // Switch possession to PLAYER so PAT / 2-Pt Choice works cleanly
          s.possession = 'PLAYER';
          setPossession('PLAYER');
          showBanner(
            'PICK-SIX! TOUCHDOWN!',
            `#${s.intInterceptorJersey} takes it ${retYds} yards to the house!`,
            '#10B981',
            2.2
          );
          setTimeout(() => {
            s.isIntReturn = false;
            setIsIntReturnActive(false);
            s.phase = 'PAT_CHOICE';
            setPhase('PAT_CHOICE');
          }, 1350);
        } else {
          const patGood = Math.random() < 0.94;
          if (patGood) addScore('OPPONENT', 1);
          showBanner(
            `${opponentTeam.abbr} PICK-SIX!`,
            `#${s.intInterceptorJersey} returns it ${retYds} yds ${patGood ? '(+7)' : '(+6)'}`,
            opponentTeam.primaryColor,
            2.2
          );
          setTimeout(() => {
            prepareNextSnap('PLAYER', 35, 1, 45);
          }, 1650);
        }
        return;
      }

      // Handle Touchdown
      if (outcome === 'TOUCHDOWN') {
        addScore(offSide, 6);
        soundEngine.playTouchdown();
        engine3DRef.current?.triggerCrowdCheer(2.6);
        spawnBurst(112, s.ball.y, '#EAB308', 24);
        if (offSide === 'PLAYER') {
          showBanner('TOUCHDOWN!', `${playerTeam.city} ${playerTeam.name} strike for 6!`, playerTeam.primaryColor, 2.0);
          setTimeout(() => {
            s.phase = 'PAT_CHOICE';
            setPhase('PAT_CHOICE');
          }, 1200);
        } else {
          // CPU auto-kicks PAT
          const patGood = Math.random() < 0.94;
          if (patGood) addScore('OPPONENT', 1);
          showBanner(
            `${opponentTeam.abbr} TOUCHDOWN`,
            patGood ? 'Extra point is good (+7)' : 'Extra point missed (+6)',
            opponentTeam.primaryColor,
            2.1
          );
          setTimeout(() => {
            prepareNextSnap('PLAYER', 35, 1, 45);
          }, 1550);
        }
        return;
      }

      // Handle Interception (downed / tackled / out of bounds after return)
      if (outcome === 'INTERCEPTION') {
        if (!wasIntReturn) {
          soundEngine.playTurnover();
          engine3DRef.current?.triggerCrowdCheer(1.8);
        } else {
          soundEngine.playWhistle();
        }
        if (offSide === 'PLAYER') {
          statsRef.current.playerTurnovers += 1;
        } else {
          statsRef.current.opponentTurnovers += 1;
        }
        const isTouchback = spotX >= 110;
        const flippedX = isTouchback ? 30 : clamp(120 - spotX, 11, 109);
        const newOffTeam = defSide === 'PLAYER' ? playerTeam : opponentTeam;
        const retYds = wasIntReturn ? Math.max(0, Math.round(s.intStartX - spotX)) : 0;
        showBanner(
          wasIntReturn ? (isTouchback ? 'TOUCHBACK — INT' : `INT RETURN · ${retYds} YDS`) : 'INTERCEPTION!',
          detailText ?? `${newOffTeam.abbr} takes over at ${formatYardLine(flippedX)}`,
          offSide === 'PLAYER' ? '#EF4444' : '#10B981',
          1.9
        );
        setTimeout(() => {
          prepareNextSnap(defSide, flippedX, 1, flippedX + 10);
        }, 1450);
        return;
      }

      // Handle Safety
      if (outcome === 'SAFETY') {
        const defSide = offSide === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
        addScore(defSide, 2);
        soundEngine.playWhistle();
        showBanner('SAFETY (+2)', 'Tackled in own end zone! Possession changes.', '#F59E0B', 2.0);
        setTimeout(() => {
          prepareNextSnap(defSide, 45, 1, 55);
        }, 1500);
        return;
      }

      // Normal play end: Tackle / Sack / OOB / Incomplete
      const nextSpot = outcome === 'INCOMPLETE' ? s.losX : clamp(spotX, 11, 109);

      if (outcome === 'INCOMPLETE') {
        soundEngine.playWhistle();
        showBanner('INCOMPLETE PASS', `${getDownOrdinal(Math.min(4, s.down + 1))} down coming up`, '#94A3B8', 1.3);
      } else if (outcome === 'SACK') {
        soundEngine.playTackle();
        showBanner('SACKED!', `Loss of ${Math.abs(yardsGained)} yards`, '#EF4444', 1.5);
      } else if (nextSpot >= s.firstDownX) {
        soundEngine.playFirstDown();
        showBanner('FIRST DOWN!', `Gain of ${yardsGained} yards · Chains move`, '#EAB308', 1.4);
      } else {
        soundEngine.playTackle();
        const label = yardsGained > 0 ? `Gain of ${yardsGained} yds` : yardsGained < 0 ? `Loss of ${Math.abs(yardsGained)} yds` : 'No gain';
        showBanner(outcome === 'OUT_OF_BOUNDS' ? 'OUT OF BOUNDS' : 'TACKLED', label, '#38BDF8', 1.25);
      }

      setTimeout(() => {
        if (nextSpot >= s.firstDownX) {
          prepareNextSnap(offSide, nextSpot, 1, nextSpot + 10);
        } else if (s.down >= 4) {
          // Turnover on downs
          const flippedX = clamp(120 - nextSpot, 15, 95);
          showBanner('TURNOVER ON DOWNS', 'Defense holds on 4th down!', '#F59E0B', 1.6);
          setTimeout(() => {
            prepareNextSnap(offSide === 'PLAYER' ? 'OPPONENT' : 'PLAYER', flippedX, 1, flippedX + 10);
          }, 900);
        } else {
          prepareNextSnap(offSide, nextSpot, s.down + 1, s.firstDownX);
        }
      }, 1150);
    },
    [addScore, opponentTeam, playerTeam, prepareNextSnap, showBanner, spawnBurst]
  );

  // Throw pass to target receiver ('1' | '2' | '3' | '4')
  const throwToReceiver = useCallback((key: '1' | '2' | '3' | '4') => {
    const s = simRef.current;
    if (s.phase !== 'LIVE' || s.ball.inAir) return;
    const qb = s.players.find((p) => p.id === 'off_qb');
    if (!qb || s.ball.carrierId !== 'off_qb') return;
    // Can't pass once QB has scrambled past LOS
    if (qb.x > s.losX + 0.6) return;

    const target = s.players.find((p) => p.receiverKey === key);
    if (!target) return;

    const throwDist = dist(qb.x, qb.y, target.x, target.y);
    const ballSpeed = 29 + (effPlayerOff - 75) * 0.25; // crisper pass velocity (yds/sec)
    const flightTime = clamp(throwDist / ballSpeed, 0.2, 0.85);

    // Lead the receiver smoothly along their current velocity
    const leadX = clamp(target.x + target.vx * flightTime * 0.62, 11, 118.5);
    const leadY = clamp(target.y + target.vy * flightTime * 0.58, 2.5, FIELD_WIDTH - 2.5);

    s.ball = {
      x: qb.x,
      y: qb.y,
      z: 1.5,
      carrierId: null,
      inAir: true,
      startX: qb.x,
      startY: qb.y,
      targetX: leadX,
      targetY: leadY,
      targetReceiverId: target.id,
      flightTime,
      elapsed: 0,
      peakZ: clamp(2.0 + throwDist * 0.12, 2.0, 6.8),
    };
    soundEngine.playThrow();
  }, [effPlayerOff]);

  // Snap the ball (or trigger special teams kick/punt)
  const snapBall = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'PRE_SNAP') return;

    const play = s.activeOffPlay;

    // Special Teams: Punt
    if (play.id === 'punt') {
      soundEngine.playKick();
      const puntYds = 36 + Math.floor(Math.random() * 14);
      const landing = s.losX + puntYds;
      const flipped = landing >= 110 ? 30 : clamp(120 - landing, 14, 85);
      s.phase = 'PLAY_OVER';
      setPhase('PLAY_OVER');
      showBanner(
        landing >= 110 ? 'TOUCHBACK PUNT' : `${puntYds}-YARD PUNT`,
        `Opponent takes over at ${formatYardLine(flipped)}`,
        '#38BDF8',
        1.6
      );
      setTimeout(() => {
        prepareNextSnap(s.possession === 'PLAYER' ? 'OPPONENT' : 'PLAYER', flipped, 1, flipped + 10);
      }, 1250);
      return;
    }

    // Special Teams: Field Goal
    if (play.id === 'field_goal') {
      if (s.possession === 'PLAYER') {
        setKickIsPAT(false);
        setKickWind(Math.round((Math.random() * 10 - 5) * 10) / 10);
        s.kickPos = 0.1;
        s.kickDir = 1;
        s.phase = 'KICK_METER';
        setPhase('KICK_METER');
      } else {
        // CPU Field goal attempt
        const fgDist = Math.round(110 - s.losX + 17);
        const makeProb = clamp(0.96 - Math.max(0, fgDist - 32) * 0.022, 0.25, 0.96);
        soundEngine.playKick();
        s.phase = 'PLAY_OVER';
        setPhase('PLAY_OVER');
        if (Math.random() < makeProb) {
          addScore('OPPONENT', 3);
          showBanner(`${fgDist}-YD FG GOOD!`, `${opponentTeam.abbr} adds 3 points`, '#F59E0B', 1.7);
          setTimeout(() => prepareNextSnap('PLAYER', 35, 1, 45), 1300);
        } else {
          const flipped = clamp(120 - s.losX, 30, 85);
          showBanner(`${fgDist}-YD FG MISSED!`, 'Wide right — Player takes over!', '#10B981', 1.7);
          setTimeout(() => prepareNextSnap('PLAYER', flipped, 1, flipped + 10), 1300);
        }
      }
      return;
    }

    // Standard Live Snap
    soundEngine.playHike();
    s.phase = 'LIVE';
    setPhase('LIVE');
    s.playElapsed = 0;
  }, [addScore, opponentTeam.abbr, prepareNextSnap, showBanner]);

  // Execute Field Goal / PAT Kick when user presses Kick
  const executeKick = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'KICK_METER') return;

    soundEngine.playKick();
    const pos = s.kickPos; // 0..1, 0.5 is dead center sweet spot
    const fgDist = kickIsPAT ? 33 : Math.round(110 - s.losX + 17);
    const windShift = kickWind * 0.012;
    const adjustedCenter = 0.5 - windShift;
    const sweetHalfWidth = kickIsPAT ? 0.17 : clamp(0.19 - Math.max(0, fgDist - 35) * 0.0045, 0.06, 0.19);
    const inRange = fgDist <= 62;
    const isGood = inRange && Math.abs(pos - adjustedCenter) <= sweetHalfWidth;

    s.phase = 'PLAY_OVER';
    setPhase('PLAY_OVER');

    if (isGood) {
      soundEngine.playFirstDown();
      addScore('PLAYER', kickIsPAT ? 1 : 3);
      showBanner(
        kickIsPAT ? 'EXTRA POINT GOOD (+1)' : `${fgDist}-YD FIELD GOAL GOOD!`,
        'Splits the uprights!',
        '#10B981',
        1.7
      );
      setTimeout(() => {
        prepareNextSnap('OPPONENT', 35, 1, 45);
      }, 1350);
    } else {
      soundEngine.playTurnover();
      const missReason = !inRange ? 'Short of the crossbar!' : pos < adjustedCenter ? 'Hooked wide left!' : 'Sliced wide right!';
      showBanner(kickIsPAT ? 'EXTRA POINT MISSED' : `${fgDist}-YD FG NO GOOD`, missReason, '#EF4444', 1.7);
      setTimeout(() => {
        if (kickIsPAT) {
          prepareNextSnap('OPPONENT', 35, 1, 45);
        } else {
          const flipped = clamp(120 - s.losX, 30, 85);
          prepareNextSnap('OPPONENT', flipped, 1, flipped + 10);
        }
      }, 1350);
    }
  }, [addScore, kickIsPAT, kickWind, prepareNextSnap, showBanner]);

  // Trigger Offensive Moves (Juke, Spin, Stiff Arm, Slide, Dive, Pump Fake) & Defensive Moves (Dive, Hit Stick, Swat, Switch)
  const triggerSpecialMove = useCallback(
    (kind: 'JUKE' | 'SPIN' | 'STIFF_ARM' | 'SLIDE' | 'OFF_DIVE' | 'PUMP_FAKE' | 'DIVE' | 'HIT_STICK' | 'SWAT' | 'SWITCH_DEF') => {
      const s = simRef.current;
      if (s.phase !== 'LIVE') return;

      const userIsBallCarrier =
        (s.possession === 'PLAYER' && !s.isIntReturn) ||
        (s.possession === 'OPPONENT' && s.isIntReturn);
      const tacklerSide: 'OFF' | 'DEF' = s.isIntReturn ? 'OFF' : 'DEF';

      // Switch to defender/tackler closest to ball / carrier
      if (!userIsBallCarrier && kind === 'SWITCH_DEF') {
        const refX = s.ball.inAir ? s.ball.targetX : s.ball.x;
        const refY = s.ball.inAir ? s.ball.targetY : s.ball.y;
        let best: FieldPlayer | null = null;
        let bestD = 999;
        for (const p of s.players) {
          if (p.side === tacklerSide) {
            const d = dist(p.x, p.y, refX, refY);
            if (d < bestD) {
              bestD = d;
              best = p;
            }
          }
        }
        if (best) {
          s.players.forEach((p) => (p.isUserControlled = p.id === best!.id));
          soundEngine.playClick();
          spawnBurst(best.x, best.y, '#38BDF8', 7);
        }
        return;
      }

      const user = s.players.find((p) => p.isUserControlled);
      if (!user) return;

      if (userIsBallCarrier) {
        if (kind === 'PUMP_FAKE') {
          if (
            s.isIntReturn ||
            s.ball.carrierId !== 'off_qb' ||
            s.ball.inAir ||
            user.x > s.losX + 0.5 ||
            s.pumpFakeCooldown > 0
          ) {
            return;
          }
          s.pumpFakeCooldown = 2.0;
          soundEngine.playClick();
          spawnBurst(user.x + 1, user.y, '#38BDF8', 10);
          // Freeze nearest 2 coverage defenders briefly so receivers create separation!
          const covDefs = s.players
            .filter((d) => d.side === 'DEF' && (d.role === 'DB' || d.role === 'LB'))
            .sort((a, b) => dist(a.x, a.y, user.x, user.y) - dist(b.x, b.y, user.x, user.y))
            .slice(0, 2);
          for (const def of covDefs) {
            def.stunTimer = Math.max(def.stunTimer, 0.7);
            spawnBurst(def.x, def.y, '#FACC15', 5);
          }
        } else if (kind === 'JUKE' && s.jukeCooldown <= 0) {
          user.jukeTimer = 0.35;
          s.jukeCooldown = 1.5;
          soundEngine.playClick();
          spawnBurst(user.x, user.y, '#FACC15', 9);
          for (const def of s.players) {
            if (def.side === tacklerSide && dist(def.x, def.y, user.x, user.y) < 3.8) {
              def.stunTimer = Math.max(def.stunTimer, 0.6);
            }
          }
        } else if (kind === 'SPIN' && s.spinCooldown <= 0) {
          user.spinTimer = 0.42;
          s.spinCooldown = 2.1;
          soundEngine.playThrow();
          spawnBurst(user.x, user.y, '#C084FC', 14);
          for (const def of s.players) {
            if (def.side === tacklerSide && dist(def.x, def.y, user.x, user.y) < 3.7) {
              def.stunTimer = Math.max(def.stunTimer, 0.72);
            }
          }
        } else if (kind === 'STIFF_ARM' && s.stiffArmCooldown <= 0) {
          user.stiffArmTimer = 0.45;
          s.stiffArmCooldown = 2.0;
          soundEngine.playTackle();
          spawnBurst(user.x + (s.isIntReturn ? -1.2 : 1.2), user.y, '#FB923C', 11);
          // Shove the closest tackler within 3.8 yards backward!
          let closest: FieldPlayer | null = null;
          let bestD = 3.8;
          for (const def of s.players) {
            if (def.side === tacklerSide) {
              const d = dist(def.x, def.y, user.x, user.y);
              if (d < bestD) {
                bestD = d;
                closest = def;
              }
            }
          }
          if (closest) {
            const ang = Math.atan2(closest.y - user.y, closest.x - user.x);
            closest.x = clamp(closest.x + Math.cos(ang) * 2.2, 0.5, 119.5);
            closest.y = clamp(closest.y + Math.sin(ang) * 2.2, 0.5, FIELD_WIDTH - 0.5);
            closest.stunTimer = Math.max(closest.stunTimer, 0.9);
          }
        } else if (
          kind === 'SLIDE' &&
          (user.slideTimer ?? 0) <= 0 &&
          (user.offDiveTimer ?? 0) <= 0 &&
          s.ball.carrierId === user.id
        ) {
          // Authentic feet-first NFL slide interacting directly with the stadium turf!
          const curSpd = Math.hypot(user.vx, user.vy);
          const dirX = curSpd > 0.6 ? user.vx / curSpd : s.isIntReturn ? -1 : 1;
          const dirY = curSpd > 0.6 ? user.vy / curSpd : 0;
          user.slideTimer = 0.58;
          user.slideDirX = dirX;
          user.slideDirY = dirY;
          user.slideSprayAccum = 0;
          user.vx = dirX * user.speed * 1.42;
          user.vy = dirY * user.speed * 1.42;
          soundEngine.playSlide();
          spawnBurst(user.x, user.y, '#263321', 14);
        } else if (
          kind === 'OFF_DIVE' &&
          (user.offDiveTimer ?? 0) <= 0 &&
          (user.slideTimer ?? 0) <= 0 &&
          s.ball.carrierId === user.id
        ) {
          const curSpd = Math.hypot(user.vx, user.vy);
          const dirX = curSpd > 0.6 ? user.vx / curSpd : s.isIntReturn ? -1 : 1;
          const dirY = curSpd > 0.6 ? (user.vy / curSpd) * 0.65 : 0;
          const dMag = Math.hypot(dirX, dirY) || 1;
          user.offDiveTimer = 0.52;
          user.slideDirX = dirX / dMag;
          user.slideDirY = dirY / dMag;
          user.slideSprayAccum = 0;
          user.diveGroundHit = false;
          user.vx = (dirX / dMag) * user.speed * 1.58;
          user.vy = (dirY / dMag) * user.speed * 1.58;
          soundEngine.playHike();
          spawnBurst(user.x, user.y, '#263321', 9);
        }
      } else {
        // Defense / Tackler special moves
        if (kind === 'DIVE' && user.diveTimer <= 0) {
          const curSpd = Math.hypot(user.vx, user.vy);
          const dirX = curSpd > 0.6 ? user.vx / curSpd : s.isIntReturn ? -1 : -1;
          const dirY = curSpd > 0.6 ? user.vy / curSpd : 0;
          user.diveTimer = 0.50;
          user.slideDirX = dirX;
          user.slideDirY = dirY;
          user.slideSprayAccum = 0;
          user.diveGroundHit = false;
          user.vx = dirX * user.speed * 1.52;
          user.vy = dirY * user.speed * 1.52;
          soundEngine.playClick();
          spawnBurst(user.x, user.y, '#263321', 8);
        } else if (kind === 'HIT_STICK' && (user.hitStickTimer ?? 0) <= 0) {
          user.hitStickTimer = 0.4;
          user.diveTimer = Math.max(user.diveTimer, 0.36);
          user.diveGroundHit = false;
          soundEngine.playHike();
          spawnBurst(user.x, user.y, '#EF4444', 12);
        } else if (kind === 'SWAT' && (user.swatTimer ?? 0) <= 0) {
          user.swatTimer = 0.55;
          soundEngine.playThrow();
          spawnBurst(user.x, user.y, '#38BDF8', 10);
        }
      }
    },
    [spawnBurst]
  );

  // Select Offensive Play during PRE_SNAP
  const handleSelectOffPlay = (play: OffensivePlay) => {
    soundEngine.playClick();
    setSelectedOffPlay(play);
    const s = simRef.current;
    if (s.phase === 'PRE_SNAP' && s.possession === 'PLAYER') {
      s.activeOffPlay = play;
      setupFormation(s.losX, 'PLAYER', play, s.activeDefPlay);
    }
  };

  // Select Defensive Play during PRE_SNAP
  const handleSelectDefPlay = (play: DefensivePlay) => {
    soundEngine.playClick();
    setSelectedDefPlay(play);
    const s = simRef.current;
    if (s.phase === 'PRE_SNAP' && s.possession === 'OPPONENT') {
      s.activeDefPlay = play;
      setupFormation(s.losX, 'OPPONENT', s.activeOffPlay, play);
    }
  };

  // Keyboard listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(key)) {
        e.preventDefault();
      }
      keysRef.current.add(key);

      const s = simRef.current;
      const userIsBallCarrier =
        (s.possession === 'PLAYER' && !s.isIntReturn) ||
        (s.possession === 'OPPONENT' && s.isIntReturn);

      if (key === ' ') {
        if (s.phase === 'PRE_SNAP') {
          snapBall();
        } else if (s.phase === 'KICK_METER') {
          executeKick();
        } else if (s.phase === 'LIVE' && !userIsBallCarrier) {
          triggerSpecialMove('DIVE');
        }
      } else if (key === '1' || key === 'j') {
        if (s.possession === 'PLAYER' && !s.isIntReturn) throwToReceiver('1');
      } else if (key === '2' || key === 'k') {
        if (s.possession === 'PLAYER' && !s.isIntReturn) throwToReceiver('2');
      } else if (key === '3' || key === 'l') {
        if (s.possession === 'PLAYER' && !s.isIntReturn) throwToReceiver('3');
      } else if (key === '4' || key === 'u') {
        if (s.possession === 'PLAYER' && !s.isIntReturn) throwToReceiver('4');
      } else if (key === 'e' || key === 'shift') {
        if (userIsBallCarrier) {
          triggerSpecialMove('JUKE');
        } else {
          triggerSpecialMove('HIT_STICK');
        }
      } else if (key === 'q') {
        if (userIsBallCarrier) triggerSpecialMove('SPIN');
      } else if (key === 'f') {
        if (userIsBallCarrier) {
          triggerSpecialMove('STIFF_ARM');
        } else {
          triggerSpecialMove('SWAT');
        }
      } else if (key === 'z') {
        if (userIsBallCarrier) triggerSpecialMove('SLIDE');
      } else if (key === 'c') {
        if (userIsBallCarrier) triggerSpecialMove('OFF_DIVE');
      } else if (key === 'r') {
        if (s.possession === 'PLAYER' && !s.isIntReturn) triggerSpecialMove('PUMP_FAKE');
      } else if (key === 'x' || key === 'tab') {
        if (!userIsBallCarrier) triggerSpecialMove('SWITCH_DEF');
      } else if (key === 'v') {
        toggleCameraMode();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [executeKick, snapBall, throwToReceiver, toggleCameraMode, triggerSpecialMove]);

  // Click directly on 3D viewport to throw to clicked receiver or snap ball
  const handleViewportClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const s = simRef.current;
    if (s.phase === 'PRE_SNAP') {
      snapBall();
      return;
    }
    if (s.phase === 'KICK_METER') {
      executeKick();
      return;
    }
    if (s.phase !== 'LIVE' || s.possession !== 'PLAYER' || s.ball.inAir) return;
    if (s.ball.carrierId !== 'off_qb') return;

    const engine = engine3DRef.current;
    if (!engine) return;
    const receivers = s.players.filter((p) => p.receiverKey);
    const pickedKey = engine.pickReceiverAtClientPoint(e.clientX, e.clientY, receivers);
    if (pickedKey) {
      throwToReceiver(pickedKey);
    }
  };

  // Main 60FPS Simulation & 3D Rendering Loop
  useEffect(() => {
    let cancelNext: (() => void) | null = null;
    let active = true;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const schedule = () => {
      if (!active) return;
      const engine = engine3DRef.current;
      if (engine) {
        cancelNext = engine.scheduleNextFrame(step);
      } else {
        const id = requestAnimationFrame(step);
        cancelNext = () => cancelAnimationFrame(id);
      }
    };

    const step = (now: number) => {
      if (!active) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const s = simRef.current;

      // Update Kick Meter oscillation
      if (s.phase === 'KICK_METER') {
        const speed = difficulty === 'ALL_MADDEN' ? 1.55 : difficulty === 'ROOKIE' ? 0.95 : 1.25;
        s.kickPos += s.kickDir * speed * dt;
        if (s.kickPos >= 0.96) {
          s.kickPos = 0.96;
          s.kickDir = -1;
        } else if (s.kickPos <= 0.04) {
          s.kickPos = 0.04;
          s.kickDir = 1;
        }
        setKickNeedle(s.kickPos);
      }

      // Banner timer auto-hide
      if (s.bannerTimer > 0 && s.phase !== 'GAME_OVER') {
        s.bannerTimer -= dt;
        if (s.bannerTimer <= 0) {
          setBanner(null);
        }
      }

      // Update particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }

      // LIVE GAMEPLAY PHYSICS
      if (s.phase === 'LIVE') {
        s.playElapsed += dt;
        if (!s.isTwoPoint) {
          s.clock = Math.max(0, s.clock - dt);
        }
        if (s.jukeCooldown > 0) {
          s.jukeCooldown = Math.max(0, s.jukeCooldown - dt);
        }
        if (s.spinCooldown > 0) {
          s.spinCooldown = Math.max(0, s.spinCooldown - dt);
        }
        if (s.stiffArmCooldown > 0) {
          s.stiffArmCooldown = Math.max(0, s.stiffArmCooldown - dt);
        }
        if (s.pumpFakeCooldown > 0) {
          s.pumpFakeCooldown = Math.max(0, s.pumpFakeCooldown - dt);
        }

        // Handoff for Run Plays
        if (s.handoffTimer > 0) {
          s.handoffTimer -= dt;
          if (s.handoffTimer <= 0 && s.ball.carrierId === 'off_qb') {
            s.ball.carrierId = 'off_rb';
            if (s.possession === 'PLAYER') {
              s.players.forEach((p) => (p.isUserControlled = p.id === 'off_rb'));
            }
          }
        }

        const keys = keysRef.current;
        const rawRight = keys.has('d') || keys.has('arrowright') ? 1 : 0;
        const rawLeft = keys.has('a') || keys.has('arrowleft') ? 1 : 0;
        const rawDown = keys.has('s') || keys.has('arrowdown') ? 1 : 0;
        const rawUp = keys.has('w') || keys.has('arrowup') ? 1 : 0;

        // Blend keyboard + Android virtual analog thumbstick seamlessly
        const axisRightLeft = clamp((rawRight - rawLeft) + touchAxisRef.current.x, -1, 1);
        const axisUpDown = clamp((rawUp - rawDown) - touchAxisRef.current.y, -1, 1);

        // Map controls intuitively to active 3D camera perspective:
        // BEHIND_QB (Madden 3D): Up = downfield (+X), Left = left sideline (-Y), Right = right sideline (+Y)
        // BEHIND_QB during Interception Return (camera flipped 180°): Up = downfield toward Pick-6 (-X)
        // BROADCAST (Sideline 3D): Right = downfield (+X), Down = near sideline (+Y)
        const moveX =
          cameraModeRef.current === 'BEHIND_QB'
            ? s.isIntReturn
              ? -axisUpDown
              : axisUpDown
            : axisRightLeft;
        const moveY =
          cameraModeRef.current === 'BEHIND_QB'
            ? s.isIntReturn
              ? -axisRightLeft
              : axisRightLeft
            : -axisUpDown;
        const userIsBallCarrier =
          (s.possession === 'PLAYER' && !s.isIntReturn) ||
          (s.possession === 'OPPONENT' && s.isIntReturn);
        const sprinting =
          (keys.has(' ') || touchSprintRef.current) && userIsBallCarrier && s.stamina > 5;

        if (sprinting && (moveX !== 0 || moveY !== 0)) {
          s.stamina = Math.max(0, s.stamina - 34 * dt);
        } else {
          s.stamina = Math.min(100, s.stamina + 20 * dt);
        }

        const carrier = s.ball.carrierId
          ? s.players.find((p) => p.id === s.ball.carrierId) ?? null
          : null;

        // CPU QB AI throwing decision when Opponent is on Offense
        if (s.possession === 'OPPONENT' && s.ball.carrierId === 'off_qb' && s.wasPassPlay && !s.cpuThrown) {
          s.cpuThrowTimer -= dt;
          const qb = s.players.find((p) => p.id === 'off_qb');
          if (qb && s.cpuThrowTimer <= 0) {
            s.cpuThrown = true;
            const receivers = s.players.filter((p) => p.receiverKey);
            // Pick most open receiver
            let chosen = receivers[0];
            let bestScore = -999;
            for (const r of receivers) {
              let minDefD = 99;
              for (const d of s.players) {
                if (d.side === 'DEF') minDefD = Math.min(minDefD, dist(r.x, r.y, d.x, d.y));
              }
              const score = minDefD + (r.x - s.losX) * 0.12 + Math.random() * 1.5;
              if (score > bestScore) {
                bestScore = score;
                chosen = r;
              }
            }
            if (chosen) {
              const d = dist(qb.x, qb.y, chosen.x, chosen.y);
              const flight = clamp(d / 22, 0.32, 1.05);
              // Slight natural QB inaccuracy so CPU passes are good, not robotic
              const scatterX = (Math.random() - 0.5) * 1.8;
              const scatterY = (Math.random() - 0.5) * 1.8;
              s.ball = {
                x: qb.x,
                y: qb.y,
                z: 1.5,
                carrierId: null,
                inAir: true,
                startX: qb.x,
                startY: qb.y,
                targetX: clamp(chosen.x + chosen.vx * flight * 0.62 + scatterX, 11, 118),
                targetY: clamp(chosen.y + chosen.vy * flight * 0.62 + scatterY, 3, FIELD_WIDTH - 3),
                targetReceiverId: chosen.id,
                flightTime: flight,
                elapsed: 0,
                peakZ: clamp(2.2 + d * 0.14, 2.2, 7),
              };
              soundEngine.playThrow();
            }
          }
        }

        // Move every player
        for (const p of s.players) {
          if (p.stunTimer > 0) {
            p.stunTimer -= dt;
            p.vx *= 0.85;
            p.vy *= 0.85;
            continue;
          }
          if (p.jukeTimer > 0) p.jukeTimer -= dt;
          if (p.diveTimer > 0) p.diveTimer -= dt;
          if ((p.spinTimer ?? 0) > 0) p.spinTimer = Math.max(0, (p.spinTimer ?? 0) - dt);
          if ((p.stiffArmTimer ?? 0) > 0) p.stiffArmTimer = Math.max(0, (p.stiffArmTimer ?? 0) - dt);
          if ((p.catchGraceTimer ?? 0) > 0) p.catchGraceTimer = Math.max(0, (p.catchGraceTimer ?? 0) - dt);
          if ((p.hitStickTimer ?? 0) > 0) p.hitStickTimer = Math.max(0, (p.hitStickTimer ?? 0) - dt);
          if ((p.swatTimer ?? 0) > 0) p.swatTimer = Math.max(0, (p.swatTimer ?? 0) - dt);

          const wasSliding = (p.slideTimer ?? 0) > 0;
          if (wasSliding) {
            p.slideTimer = Math.max(0, (p.slideTimer ?? 0) - dt);
          }

          const wasOffDiving = (p.offDiveTimer ?? 0) > 0;
          if (wasOffDiving) {
            p.offDiveTimer = Math.max(0, (p.offDiveTimer ?? 0) - dt);
          }

          const spawnTurfSpray = (pl: FieldPlayer, count: number) => {
            const spdNow = Math.hypot(pl.vx, pl.vy) || 1;
            const backX = -pl.vx / spdNow;
            const backY = -pl.vy / spdNow;
            for (let k = 0; k < count; k++) {
              const spread = (Math.random() - 0.5) * 1.4;
              const cosS = Math.cos(spread);
              const sinS = Math.sin(spread);
              const pxDir = backX * cosS - backY * sinS;
              const pyDir = backX * sinS + backY * cosS;
              const pSpd = 2.2 + Math.random() * 4.8;
              s.particles.push({
                x: pl.x + (Math.random() - 0.5) * 0.4,
                y: pl.y + (Math.random() - 0.5) * 0.4,
                vx: pxDir * pSpd,
                vy: pyDir * pSpd,
                life: 0.32 + Math.random() * 0.28,
                maxLife: 0.58,
                color: k % 2 === 0 ? '#1b211a' : '#263321',
                size: 2.0 + Math.random() * 2.2,
              });
            }
          };

          // USER-CONTROLLED PLAYER
          if (p.isUserControlled) {
            let spd = p.speed;
            if (sprinting) spd *= 1.25;
            if ((p.catchGraceTimer ?? 0) > 0) spd *= 1.15;
            if (p.jukeTimer > 0) spd *= 1.32;
            if ((p.spinTimer ?? 0) > 0) spd *= 1.24;
            if ((p.stiffArmTimer ?? 0) > 0) spd *= 1.08;

            if ((p.slideTimer ?? 0) > 0) {
              // Feet-first ground slide: realistic turf friction deceleration + continuous grass/pellet spray!
              const drag = Math.exp(-3.6 * dt);
              p.vx *= drag;
              p.vy *= drag;
              p.slideSprayAccum = (p.slideSprayAccum ?? 0) + dt;
              if (p.slideSprayAccum >= 0.032 && Math.hypot(p.vx, p.vy) > 1.4) {
                p.slideSprayAccum = 0;
                spawnTurfSpray(p, 4);
              }
            } else if ((p.offDiveTimer ?? 0) > 0) {
              // 2-phase headfirst dive: airborne lunge -> hard turf impact & friction belly-skid!
              const diveProg = clamp(1 - (p.offDiveTimer ?? 0) / 0.52, 0, 1);
              if (diveProg < 0.38) {
                const dx = p.slideDirX ?? (s.isIntReturn ? -1 : 1);
                const dy = p.slideDirY ?? 0;
                p.vx = dx * p.speed * 1.58;
                p.vy = dy * p.speed * 1.58;
              } else {
                if (!p.diveGroundHit) {
                  p.diveGroundHit = true;
                  soundEngine.playSlide();
                  spawnTurfSpray(p, 12);
                }
                const drag = Math.exp(-5.2 * dt);
                p.vx *= drag;
                p.vy *= drag;
                p.slideSprayAccum = (p.slideSprayAccum ?? 0) + dt;
                if (p.slideSprayAccum >= 0.036 && Math.hypot(p.vx, p.vy) > 1.2) {
                  p.slideSprayAccum = 0;
                  spawnTurfSpray(p, 3);
                }
              }
            } else if (p.diveTimer > 0) {
              // 2-phase defensive dive tackle: airborne launch -> turf slam & grass skid!
              const diveProg = clamp(1 - p.diveTimer / 0.50, 0, 1);
              if (diveProg < 0.38) {
                const mag = Math.hypot(moveX, moveY);
                if (mag > 0) {
                  p.vx = (moveX / mag) * p.speed * 1.52;
                  p.vy = (moveY / mag) * p.speed * 1.52;
                }
              } else {
                if (!p.diveGroundHit) {
                  p.diveGroundHit = true;
                  soundEngine.playSlide();
                  spawnTurfSpray(p, 11);
                }
                const drag = Math.exp(-5.4 * dt);
                p.vx *= drag;
                p.vy *= drag;
                p.slideSprayAccum = (p.slideSprayAccum ?? 0) + dt;
                if (p.slideSprayAccum >= 0.038 && Math.hypot(p.vx, p.vy) > 1.2) {
                  p.slideSprayAccum = 0;
                  spawnTurfSpray(p, 3);
                }
              }
            } else {
              const mag = Math.hypot(moveX, moveY);
              if (mag > 0) {
                p.vx = (moveX / mag) * spd;
                p.vy = (moveY / mag) * spd;
              } else if ((p.catchGraceTimer ?? 0) > 0 && s.ball.carrierId === p.id) {
                // Keep natural forward momentum right after catch / interception while camera whips around!
                if (s.isIntReturn && p.side === 'DEF') {
                  p.vx = Math.min(p.vx * 0.94, -p.speed * 0.78);
                  p.vy *= 0.85;
                } else if (!s.isIntReturn && p.side === 'OFF') {
                  p.vx = Math.max(p.vx * 0.94, p.speed * 0.72);
                  p.vy *= 0.85;
                } else {
                  p.vx *= 0.72;
                  p.vy *= 0.72;
                }
              } else {
                p.vx *= 0.72;
                p.vy *= 0.72;
              }
            }

            // If a ball-carrier slide or dive just finished on the turf without crossing the goal line, rule them down!
            const finishedGroundSlide =
              (wasSliding && (p.slideTimer ?? 0) <= 0) ||
              (wasOffDiving && (p.offDiveTimer ?? 0) <= 0);
            if (finishedGroundSlide && s.ball.carrierId === p.id) {
              if (s.isIntReturn && p.x > 10) {
                resolvePlay(
                  'INTERCEPTION',
                  p.x,
                  `Downed after ${Math.max(0, Math.round(s.intStartX - p.x))}-yd INT return`
                );
              } else if (!s.isIntReturn && p.x < 110) {
                resolvePlay('TACKLE', p.x);
              }
            }
          } else if (p.side === 'OFF') {
            // AI OFFENSIVE PLAYERS
            if (s.isIntReturn && carrier) {
              // Chase down the intercepting defender to try to stop the Pick-6!
              let blocked = false;
              for (const defBlocker of s.players) {
                if (
                  defBlocker.side === 'DEF' &&
                  defBlocker.id !== carrier.id &&
                  dist(p.x, p.y, defBlocker.x, defBlocker.y) < 1.9
                ) {
                  blocked = true;
                  break;
                }
              }
              const chaseBase =
                p.role === 'OL' ? 0.62 : p.role === 'QB' ? 0.74 : 0.86;
              const chaseFactor = blocked ? 0.32 : chaseBase;
              const tx = carrier.x + carrier.vx * 0.14;
              const ty = carrier.y + carrier.vy * 0.14;
              const ang = Math.atan2(ty - p.y, tx - p.x);
              p.vx = Math.cos(ang) * p.speed * chaseFactor;
              p.vy = Math.sin(ang) * p.speed * chaseFactor;
            } else if (p.role === 'OL') {
              // Block nearest rushing defender
              let nearestDef: FieldPlayer | null = null;
              let bestD = 12;
              for (const def of s.players) {
                if (def.side === 'DEF' && (def.role === 'DL' || def.role === 'LB')) {
                  const d = dist(p.x, p.y, def.x, def.y);
                  if (d < bestD) {
                    bestD = d;
                    nearestDef = def;
                  }
                }
              }
              if (nearestDef) {
                const ang = Math.atan2(nearestDef.y - p.y, nearestDef.x - p.x);
                p.vx = Math.cos(ang) * p.speed * 0.75;
                p.vy = Math.sin(ang) * p.speed * 0.75;
              }
            } else if (p.id === s.ball.carrierId) {
              // AI Ball Carrier (CPU offense or handoff transition)
              if (p.role === 'QB' && s.wasPassPlay && !s.cpuThrown) {
                // Drop back in pocket
                const pocketX = s.losX - 6.5;
                p.vx = p.x > pocketX ? -p.speed * 0.65 : 0;
                p.vy = Math.sin(s.playElapsed * 2.5) * 1.4;
              } else {
                // Run downfield avoiding closest defender
                let steerY = 0;
                if (s.activeOffPlay.rbAction === 'SWEEP_TOP' && s.playElapsed < 1.1) {
                  steerY = -1;
                } else if (s.activeOffPlay.rbAction === 'SWEEP_BOT' && s.playElapsed < 1.1) {
                  steerY = 1;
                } else {
                  for (const def of s.players) {
                    if (def.side === 'DEF') {
                      const d = dist(p.x, p.y, def.x, def.y);
                      if (d < 5.5 && def.x > p.x - 1) {
                        steerY += def.y > p.y ? -1.4 : 1.4;
                      }
                    }
                  }
                }
                const dirY = clamp(steerY, -0.75, 0.75);
                const mag = Math.hypot(1, dirY);
                const carrierFactor = s.possession === 'OPPONENT' ? 0.91 : 1.0;
                p.vx = (1 / mag) * p.speed * carrierFactor;
                p.vy = (dirY / mag) * p.speed * carrierFactor;
              }
            } else if (p.route && p.route.length > 0 && !s.ball.inAir && s.ball.carrierId === 'off_qb') {
              if (p.routeIdx < p.route.length) {
                // Run assigned pass route waypoints
                const wp = p.route[p.routeIdx];
                const tx = clamp(p.routeOriginX + wp.dx, 5, 118);
                const ty = clamp(p.routeOriginY + wp.dy, 3, FIELD_WIDTH - 3);
                const d = dist(p.x, p.y, tx, ty);
                if (d < 1.45) {
                  p.routeIdx += 1;
                  if (p.routeIdx >= p.route.length) {
                    // Route finished — transition seamlessly into live scramble drill toward open grass
                    p.scrambleDirY = p.y > FIELD_WIDTH / 2 ? -1 : 1;
                  }
                }
                const ang = Math.atan2(ty - p.y, tx - p.x);
                p.vx = Math.cos(ang) * p.speed;
                p.vy = Math.sin(ang) * p.speed;
              } else {
                // Scramble Drill: keep moving into open space away from defenders!
                if (!p.scrambleDirY) {
                  p.scrambleDirY = p.y > FIELD_WIDTH / 2 ? -1 : 1;
                }
                if (p.y < 6.5) p.scrambleDirY = 1;
                else if (p.y > FIELD_WIDTH - 6.5) p.scrambleDirY = -1;

                // Find closest defender to separate away from coverage
                let evadeX = 0;
                let evadeY = 0;
                let nearestDefD = 99;
                for (const def of s.players) {
                  if (def.side === 'DEF') {
                    const d = dist(p.x, p.y, def.x, def.y);
                    if (d < nearestDefD) {
                      nearestDefD = d;
                      if (d < 7.5 && d > 0.1) {
                        evadeX = (p.x - def.x) / d;
                        evadeY = (p.y - def.y) / d;
                      }
                    }
                  }
                }

                // Glide deeper downfield if room remains, or work horizontally along the end zone
                const pushDownfield =
                  p.x < 106 ? 0.52 : p.x < 115 ? 0.18 : -0.15;
                let dirX = pushDownfield + evadeX * 0.45;
                let dirY = p.scrambleDirY * 0.85 + evadeY * 0.55;

                // Keep inside playable bounds (never drift behind LOS or out the back of endzone)
                if (p.x < s.losX + 2) dirX = Math.max(dirX, 0.7);
                if (p.x > 116.5) dirX = Math.min(dirX, -0.35);

                const mag = Math.hypot(dirX, dirY) || 1;
                const scrambleSpd = p.speed * 0.88;
                p.vx = (dirX / mag) * scrambleSpd;
                p.vy = (dirY / mag) * scrambleSpd;
              }
            } else if (s.ball.inAir && s.ball.targetReceiverId === p.id) {
              // Receiver aggressively tracks thrown pass to catch spot!
              const ang = Math.atan2(s.ball.targetY - p.y, s.ball.targetX - p.x);
              const d = dist(p.x, p.y, s.ball.targetX, s.ball.targetY);
              const spd = d < 0.5 ? 0 : p.speed * (s.possession === 'PLAYER' ? 1.32 : 1.12);
              p.vx = Math.cos(ang) * spd;
              p.vy = Math.sin(ang) * spd;
            } else {
              // Run block downfield
              p.vx = p.speed * 0.55;
              p.vy = 0;
            }
          } else {
            // AI DEFENSIVE PLAYERS
            if (s.isIntReturn && carrier) {
              if (p.id === carrier.id) {
                // CPU defender returning an interception toward x = 10 for a Pick-6!
                let steerY = 0;
                for (const chaser of s.players) {
                  if (chaser.side === 'OFF') {
                    const d = dist(p.x, p.y, chaser.x, chaser.y);
                    if (d < 6.0 && chaser.x < p.x + 1.5) {
                      steerY += chaser.y > p.y ? -1.45 : 1.45;
                    }
                  }
                }
                if (p.y < 5.5) steerY += 1.2;
                if (p.y > FIELD_WIDTH - 5.5) steerY -= 1.2;
                const dirY = clamp(steerY, -0.78, 0.78);
                const mag = Math.hypot(-1, dirY);
                p.vx = (-1 / mag) * p.speed * 0.94;
                p.vy = (dirY / mag) * p.speed * 0.94;
              } else {
                // Convoy blocker! Screen nearest offensive chaser threatening the Pick-6 returner
                let nearestThreat: FieldPlayer | null = null;
                let bestD = 15;
                for (const chaser of s.players) {
                  if (chaser.side === 'OFF') {
                    const dToCarrier = dist(chaser.x, chaser.y, carrier.x, carrier.y);
                    const dToMe = dist(p.x, p.y, chaser.x, chaser.y);
                    const score = dToCarrier * 0.65 + dToMe * 0.5;
                    if (score < bestD) {
                      bestD = score;
                      nearestThreat = chaser;
                    }
                  }
                }
                if (nearestThreat) {
                  const ang = Math.atan2(nearestThreat.y - p.y, nearestThreat.x - p.x);
                  p.vx = Math.cos(ang) * p.speed * 0.88;
                  p.vy = Math.sin(ang) * p.speed * 0.88;
                } else {
                  p.vx = -p.speed * 0.82;
                  p.vy = 0;
                }
              }
            } else {
            const pursueTarget = s.ball.inAir
              ? { x: s.ball.targetX, y: s.ball.targetY }
              : carrier
                ? { x: carrier.x + carrier.vx * 0.16, y: carrier.y + carrier.vy * 0.16 }
                : null;

            const ballCrossedLos = carrier ? carrier.x > s.losX + 0.5 : false;

            if (p.role === 'DL' || (p.role === 'LB' && !p.assignTargetId && s.activeDefPlay.style === 'BLITZ')) {
              // Pass rush / tackle pursuit
              if (pursueTarget) {
                // Slow down if engaged with OL
                let engaged = false;
                for (const ol of s.players) {
                  if (ol.role === 'OL' && dist(p.x, p.y, ol.x, ol.y) < 1.85) {
                    engaged = true;
                    break;
                  }
                }
                const rushFactor = engaged
                  ? s.possession === 'PLAYER'
                    ? 0.26
                    : 0.34
                  : s.possession === 'PLAYER'
                    ? 0.84
                    : 0.94;
                const ang = Math.atan2(pursueTarget.y - p.y, pursueTarget.x - p.x);
                p.vx = Math.cos(ang) * p.speed * rushFactor;
                p.vy = Math.sin(ang) * p.speed * rushFactor;
              }
            } else if (s.ball.inAir || ballCrossedLos || s.ball.carrierId === 'off_rb') {
              // Break on the ball / pursue runner (give player passes realistic reaction window)
              if (pursueTarget) {
                const airReactionDelay =
                  s.ball.inAir && s.possession === 'PLAYER' && s.ball.elapsed < s.ball.flightTime * 0.25;
                const breakSpeed =
                  s.ball.inAir && s.possession === 'PLAYER'
                    ? airReactionDelay
                      ? 0.52
                      : 0.78
                    : 0.95;
                const ang = Math.atan2(pursueTarget.y - p.y, pursueTarget.x - p.x);
                p.vx = Math.cos(ang) * p.speed * breakSpeed;
                p.vy = Math.sin(ang) * p.speed * breakSpeed;
              }
            } else if (p.assignTargetId) {
              // Man coverage shadowing assigned receiver
              const wr = s.players.find((o) => o.id === p.assignTargetId);
              if (wr) {
                const cushionX = wr.x + (s.possession === 'PLAYER' ? 2.4 : 1.8);
                const cushionY = wr.y;
                const ang = Math.atan2(cushionY - p.y, cushionX - p.x);
                const d = dist(p.x, p.y, cushionX, cushionY);
                const spd = d < 1.0 ? wr.speed * 0.68 : p.speed * (s.possession === 'PLAYER' ? 0.85 : 0.92);
                p.vx = Math.cos(ang) * spd;
                p.vy = Math.sin(ang) * spd;
              }
            } else if (p.zoneX !== undefined && p.zoneY !== undefined) {
              // Zone coverage hovering deep
              const d = dist(p.x, p.y, p.zoneX, p.zoneY);
              if (d > 1.2) {
                const ang = Math.atan2(p.zoneY - p.y, p.zoneX - p.x);
                p.vx = Math.cos(ang) * p.speed * 0.72;
                p.vy = Math.sin(ang) * p.speed * 0.72;
              } else {
                p.vx *= 0.8;
                p.vy *= 0.8;
              }
            }
            }
          }

          p.x = clamp(p.x + p.vx * dt, 0.5, 119.5);
          p.y = clamp(p.y + p.vy * dt, 0.5, FIELD_WIDTH - 0.5);
        }

        // Update Ball in Air
        if (s.ball.inAir) {
          s.ball.elapsed += dt;
          const t = clamp(s.ball.elapsed / s.ball.flightTime, 0, 1);

          // Subtle lead adjustment on player passes without magnetically guaranteeing every catch
          if (s.possession === 'PLAYER' && s.ball.targetReceiverId) {
            const tr = s.players.find((p) => p.id === s.ball.targetReceiverId);
            if (tr) {
              s.ball.targetX += (tr.x - s.ball.targetX) * Math.min(1, dt * 2.1);
              s.ball.targetY += (tr.y - s.ball.targetY) * Math.min(1, dt * 2.1);
            }
          }

          s.ball.x = s.ball.startX + (s.ball.targetX - s.ball.startX) * t;
          s.ball.y = s.ball.startY + (s.ball.targetY - s.ball.startY) * t;
          s.ball.z = 4 * s.ball.peakZ * t * (1 - t);

          if (t >= 1) {
            s.ball.inAir = false;
            s.ball.z = 0;

            // Evaluate Catch vs Pass Breakup (Incomplete) vs Interception!
            const targetRec = s.players.find((p) => p.id === s.ball.targetReceiverId);
            let catchRec: FieldPlayer | null = targetRec ?? null;
            let recDist = targetRec ? dist(targetRec.x, targetRec.y, s.ball.x, s.ball.y) : 99;

            // Also let another nearby offensive receiver/RB snag the pass if closer
            for (const off of s.players) {
              if (off.side === 'OFF' && (off.receiverKey || off.role === 'RB')) {
                const d = dist(off.x, off.y, s.ball.x, s.ball.y);
                if (d < recDist) {
                  recDist = d;
                  catchRec = off;
                }
              }
            }

            let closestDef: FieldPlayer | null = null;
            let defDist = 99;
            for (const def of s.players) {
              if (def.side === 'DEF') {
                const d = dist(def.x, def.y, s.ball.x, s.ball.y);
                if (d < defDist) {
                  defDist = d;
                  closestDef = def;
                }
              }
            }

            const isPlayerOffense = s.possession === 'PLAYER';
            const catchRadius = isPlayerOffense ? 4.1 : 3.3;
            const recInRange = Boolean(catchRec && recDist < catchRadius);

            const completeCatch = (rec: FieldPlayer) => {
              rec.x = clamp(s.ball.x, 1, 119);
              rec.y = clamp(s.ball.y, 1.5, FIELD_WIDTH - 1.5);
              s.ball.carrierId = rec.id;
              soundEngine.playCatch();
              spawnBurst(rec.x, rec.y, '#10B981', 14);
              if (isPlayerOffense) {
                // Give the user full Run-After-Catch control instead of getting immediately tackled!
                rec.catchGraceTimer = 0.68;
                rec.vx = rec.speed * 0.85;
                rec.vy = 0;
                for (const def of s.players) {
                  if (def.side === 'DEF') {
                    const d = dist(def.x, def.y, rec.x, rec.y);
                    if (d < 3.6) {
                      const pushAng = Math.atan2(def.y - rec.y, def.x - rec.x);
                      const pushDist = Math.max(0.8, 3.2 - d);
                      def.x = clamp(def.x + Math.cos(pushAng) * pushDist * 0.55, 0.5, 119.5);
                      def.y = clamp(def.y + Math.sin(pushAng) * pushDist * 0.55, 0.5, FIELD_WIDTH - 0.5);
                      def.stunTimer = Math.max(def.stunTimer, 0.62);
                    }
                  }
                }
                s.players.forEach((p) => (p.isUserControlled = p.id === rec.id));
              }
            };

            const startInterceptionReturn = (interceptor: FieldPlayer) => {
              interceptor.x = clamp(s.ball.x, 1, 119);
              interceptor.y = clamp(s.ball.y, 1.5, FIELD_WIDTH - 1.5);
              s.isIntReturn = true;
              s.intStartX = interceptor.x;
              s.intInterceptorJersey = interceptor.jersey;
              setIsIntReturnActive(true);
              s.ball.carrierId = interceptor.id;
              s.ball.inAir = false;
              s.ball.z = 0.5;
              // Give the interceptor a brief grace burst so they can pivot upfield as the 3D camera whips around 180°!
              interceptor.catchGraceTimer = 0.65;
              interceptor.vx = -interceptor.speed * 0.9;
              interceptor.vy = 0;

              // Stun any nearby offensive players briefly so the interceptor isn't insta-tackled
              for (const off of s.players) {
                if (off.side === 'OFF') {
                  const d = dist(off.x, off.y, interceptor.x, interceptor.y);
                  if (d < 3.4) {
                    const pushAng = Math.atan2(off.y - interceptor.y, off.x - interceptor.x);
                    off.x = clamp(off.x + Math.cos(pushAng) * 1.4, 0.5, 119.5);
                    off.y = clamp(off.y + Math.sin(pushAng) * 1.4, 0.5, FIELD_WIDTH - 0.5);
                    off.stunTimer = Math.max(off.stunTimer, 0.58);
                  }
                }
              }

              soundEngine.playTurnover();
              engine3DRef.current?.triggerCrowdCheer(2.1);
              spawnBurst(interceptor.x, interceptor.y, '#EF4444', 20);

              if (!isPlayerOffense) {
                // Player intercepted the CPU! Give full control of the DB to run for a Pick-6!
                s.players.forEach((p) => (p.isUserControlled = p.id === interceptor.id));
                showBanner(
                  'INTERCEPTED!',
                  `#${interceptor.jersey} picks it off — TAKE IT TO THE HOUSE FOR A PICK-6!`,
                  '#10B981',
                  1.7
                );
              } else {
                // CPU intercepted the player — hand control to nearest offensive chaser to stop the Pick-6!
                let bestChaser: FieldPlayer | null = null;
                let bestD = 999;
                for (const off of s.players) {
                  if (off.side === 'OFF' && off.role !== 'OL') {
                    const d = dist(off.x, off.y, interceptor.x, interceptor.y);
                    if (d < bestD) {
                      bestD = d;
                      bestChaser = off;
                    }
                  }
                }
                if (bestChaser) {
                  s.players.forEach((p) => (p.isUserControlled = p.id === bestChaser!.id));
                }
                showBanner(
                  'INTERCEPTED!',
                  `Chase down #${interceptor.jersey} to stop the Pick-6!`,
                  '#EF4444',
                  1.7
                );
              }
            };

            const roll = Math.random();

            // User-controlled defender making a play on the ball (lurk / swat)
            const swatReach = closestDef && (closestDef.swatTimer ?? 0) > 0 ? 2.85 : 2.2;
            if (closestDef && closestDef.isUserControlled && defDist < swatReach) {
              const userIntChance =
                (closestDef.swatTimer ?? 0) > 0 ? 0.34 : closestDef.diveTimer > 0 ? 0.36 : 0.24;
              const userBreakupEnd = userIntChance + ((closestDef.swatTimer ?? 0) > 0 ? 0.6 : 0.56);
              if (roll < userIntChance) {
                startInterceptionReturn(closestDef);
              } else if (roll < userBreakupEnd || !recInRange) {
                spawnBurst(s.ball.x, s.ball.y, '#94A3B8', 10);
                resolvePlay('INCOMPLETE', s.losX);
              } else if (catchRec) {
                completeCatch(catchRec);
              }
            } else if (recInRange && catchRec) {
              // Coverage-based catch vs pass breakup vs rare interception
              if (defDist < 1.75 && closestDef) {
                // Tight coverage: mostly pass breakups or tough catches, occasional INT
                const catchProb = isPlayerOffense ? 0.44 : 0.34;
                const intProb = isPlayerOffense ? 0.1 : 0.14;
                if (roll < catchProb) {
                  completeCatch(catchRec);
                } else if (roll < catchProb + intProb) {
                  startInterceptionReturn(closestDef);
                } else {
                  spawnBurst(s.ball.x, s.ball.y, '#94A3B8', 10);
                  resolvePlay('INCOMPLETE', s.losX);
                }
              } else if (defDist < 3.2 && closestDef) {
                // Moderate coverage: solid completion rate with occasional PBU/drop, very rare INT
                const catchProb = isPlayerOffense ? 0.68 : 0.54;
                const intProb = isPlayerOffense ? 0.03 : 0.05;
                if (roll < catchProb) {
                  completeCatch(catchRec);
                } else if (roll < catchProb + intProb) {
                  startInterceptionReturn(closestDef);
                } else {
                  spawnBurst(s.ball.x, s.ball.y, '#94A3B8', 10);
                  resolvePlay('INCOMPLETE', s.losX);
                }
              } else {
                // Wide open: high completion rate, occasional realistic drop/overthrow
                const openCatchProb = isPlayerOffense ? 0.87 : 0.78;
                if (roll < openCatchProb) {
                  completeCatch(catchRec);
                } else {
                  spawnBurst(s.ball.x, s.ball.y, '#94A3B8', 8);
                  resolvePlay('INCOMPLETE', s.losX);
                }
              }
            } else if (closestDef && defDist < 1.8 && roll < 0.22) {
              // Off-target throw straight to an uncontested defender
              startInterceptionReturn(closestDef);
            } else {
              resolvePlay('INCOMPLETE', s.losX);
            }
          }
        } else if (carrier) {
          // Ball moves with carrier
          s.ball.x = carrier.x;
          s.ball.y = carrier.y;
          s.ball.z = 0.5;

          if (s.isIntReturn) {
            // LIVE INTERCEPTION RETURN (running left toward x <= 10 for a PICK-6!)
            if (carrier.x <= 10) {
              resolvePlay('PICK_SIX', 10);
            } else if (carrier.y <= 1.1 || carrier.y >= FIELD_WIDTH - 1.1) {
              const retYds = Math.max(0, Math.round(s.intStartX - carrier.x));
              resolvePlay('INTERCEPTION', carrier.x, `Out of bounds after ${retYds}-yd INT return`);
            } else if ((carrier.catchGraceTimer ?? 0) <= 0) {
              for (const chaser of s.players) {
                if (chaser.side === 'OFF' && chaser.stunTimer <= 0) {
                  const baseRadius = s.possession === 'OPPONENT' ? 1.38 : 1.55;
                  const hitBonus = (chaser.hitStickTimer ?? 0) > 0 ? 0.55 : 0;
                  const tackleRadius = (chaser.diveTimer > 0 ? baseRadius + 0.85 : baseRadius) + hitBonus;
                  if (dist(chaser.x, chaser.y, carrier.x, carrier.y) < tackleRadius) {
                    // Returner elusive / power moves can break tackles on the way to a Pick-6!
                    if ((carrier.spinTimer ?? 0) > 0 && Math.random() < 0.85) {
                      chaser.stunTimer = 0.78;
                      spawnBurst(carrier.x, carrier.y, '#C084FC', 12);
                      continue;
                    }
                    if ((carrier.stiffArmTimer ?? 0) > 0 && Math.random() < 0.8) {
                      chaser.stunTimer = 0.85;
                      spawnBurst(carrier.x, carrier.y, '#FB923C', 11);
                      continue;
                    }
                    if (carrier.jukeTimer > 0 && Math.random() < 0.72) {
                      chaser.stunTimer = 0.65;
                      spawnBurst(carrier.x, carrier.y, '#FACC15', 8);
                      continue;
                    }

                    spawnBurst(carrier.x, carrier.y, '#F8FAFC', 14);
                    soundEngine.playTackle();
                    const retYds = Math.max(0, Math.round(s.intStartX - carrier.x));
                    resolvePlay(
                      'INTERCEPTION',
                      carrier.x,
                      `Tackled by #${chaser.jersey} after ${retYds}-yd INT return`
                    );
                    break;
                  }
                }
              }
            }
          } else {
            // STANDARD OFFENSIVE POSSESSION (running right toward x >= 110)
            if (carrier.x >= 110) {
              resolvePlay('TOUCHDOWN', 110);
            } else if (carrier.y <= 1.1 || carrier.y >= FIELD_WIDTH - 1.1) {
              // Out of bounds
              resolvePlay('OUT_OF_BOUNDS', carrier.x);
            } else if ((carrier.catchGraceTimer ?? 0) <= 0) {
              // Check Tackles (respecting post-catch RAC grace window!)
              for (const def of s.players) {
                if (def.side === 'DEF' && def.stunTimer <= 0) {
                  const baseRadius = s.possession === 'PLAYER' ? 1.42 : 1.65;
                  const hitBonus = (def.hitStickTimer ?? 0) > 0 ? 0.55 : 0;
                  const tackleRadius = (def.diveTimer > 0 ? baseRadius + 0.9 : baseRadius) + hitBonus;
                  if (dist(def.x, def.y, carrier.x, carrier.y) < tackleRadius) {
                    // Offensive elusive / power move tackle breaks!
                    if ((carrier.spinTimer ?? 0) > 0 && Math.random() < 0.85) {
                      def.stunTimer = 0.78;
                      spawnBurst(carrier.x, carrier.y, '#C084FC', 12);
                      continue;
                    }
                    if ((carrier.stiffArmTimer ?? 0) > 0 && Math.random() < 0.8) {
                      def.stunTimer = 0.85;
                      spawnBurst(carrier.x, carrier.y, '#FB923C', 11);
                      continue;
                    }
                    if (carrier.jukeTimer > 0 && Math.random() < 0.72) {
                      def.stunTimer = 0.65;
                      spawnBurst(carrier.x, carrier.y, '#FACC15', 8);
                      continue;
                    }

                    // User Hit Stick can force a dramatic turnover fumble on defense!
                    if (
                      s.possession === 'OPPONENT' &&
                      def.isUserControlled &&
                      (def.hitStickTimer ?? 0) > 0 &&
                      Math.random() < 0.18
                    ) {
                      spawnBurst(carrier.x, carrier.y, '#EF4444', 22);
                      resolvePlay('INTERCEPTION', carrier.x, `Forced Fumble by #${def.jersey}!`);
                      break;
                    }

                    spawnBurst(carrier.x, carrier.y, '#F8FAFC', 14);
                    if (carrier.x <= 10) {
                      resolvePlay('SAFETY', 10);
                    } else if (carrier.role === 'QB' && carrier.x < s.losX - 0.5) {
                      resolvePlay('SACK', carrier.x);
                    } else {
                      resolvePlay('TACKLE', carrier.x);
                    }
                    break;
                  }
                }
              }
            }
          }
        }

        // Track camera reference position & throttled HUD sync (~10fps for clock/stamina/juke bars)
        s.camX = s.ball.x;
        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.1) {
          hudSyncAccum = 0;
          setClock(s.clock);
          setStaminaPct(Math.round(s.stamina));
          setJukeReadyPct(Math.round((1 - s.jukeCooldown / 1.75) * 100));
          setIsQbWithBall(
            s.phase === 'LIVE' &&
              s.possession === 'PLAYER' &&
              !s.isIntReturn &&
              s.ball.carrierId === 'off_qb' &&
              !s.ball.inAir &&
              s.handoffTimer <= 0
          );
        }
      }

      // RENDER 3D STADIUM SCENE
      engine3DRef.current?.renderFrame({
        phase: s.phase,
        possession: s.possession,
        losX: s.losX,
        firstDownX: s.firstDownX,
        players: s.players,
        ball: s.ball,
        particles: s.particles,
        playerScore: s.playerScore,
        opponentScore: s.opponentScore,
        quarter: s.quarter,
        clockSeconds: s.clock,
        isIntReturn: s.isIntReturn,
      });

      schedule();
    };

    schedule();
    return () => {
      active = false;
      if (cancelNext) cancelNext();
    };
  }, [difficulty, opponentTeam, playerTeam, resolvePlay, spawnBurst]);

  // Helper to compute team colors for offense/defense
  const offTeam = possession === 'PLAYER' ? playerTeam : opponentTeam;
  const defTeam = possession === 'PLAYER' ? opponentTeam : playerTeam;

  const fgDistanceYards = Math.round(110 - ballX + 17);

  const toggleMute = () => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  };

  const yardsToGo = Math.max(1, Math.round(firstDownX - ballX));
  const isGoalToGo = firstDownX >= 110;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#0B111B] text-slate-100 flex flex-col">
      {/* Broadcast Scorebug Header */}
      <header className="border-b border-white/10 bg-[#0E1624] px-3 lg:px-6 py-2.5 sm:py-3 safe-top">
        <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 min-w-0">
          {/* Scorebug Matchup */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <BrandLogo size={34} className="hidden sm:block border-amber-400/40" />
            <div className="flex items-center gap-2">
              <TeamCrest team={playerTeam} size={30} />
              <div>
                <div className="flex items-center gap-1">
                  <span className="font-display text-base sm:text-lg font-bold tracking-wide text-white leading-none">
                    {playerTeam.abbr}
                  </span>
                  {possession === 'PLAYER' && (
                    <span className="text-[10px] font-semibold text-amber-400">BALL</span>
                  )}
                </div>
                <span className="text-[11px] sm:text-xs text-slate-400">You · {Math.round((effPlayerOff + effPlayerDef) / 2)}</span>
              </div>
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-white font-mono-num ml-0.5 min-w-[24px] text-right">
                {playerScore}
              </span>
            </div>

            <div className="h-7 w-px bg-white/10" />

            <div className="flex items-center gap-2">
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-white font-mono-num mr-0.5 min-w-[24px] text-left">
                {opponentScore}
              </span>
              <div className="text-right">
                <div className="flex items-center justify-end gap-1">
                  {possession === 'OPPONENT' && (
                    <span className="text-[10px] font-semibold text-amber-400">BALL</span>
                  )}
                  <span className="font-display text-base sm:text-lg font-bold tracking-wide text-white leading-none">
                    {opponentTeam.abbr}
                  </span>
                </div>
                <span className="text-[11px] sm:text-xs text-slate-400">CPU · {opponentTeam.ovr}</span>
              </div>
              <TeamCrest team={opponentTeam} size={30} />
            </div>
          </div>

          {/* Center Broadcast Game Situation */}
          <div className="flex items-center gap-2.5 sm:gap-4 text-xs sm:text-sm bg-[#141F32] border border-white/10 rounded-lg px-3 sm:px-4 py-1.5 sm:py-2 max-w-full overflow-x-auto">
            <span className="font-display font-bold text-amber-400 text-sm sm:text-base tracking-wide">
              {quarter <= 4 ? `Q${quarter}` : 'OT'}
            </span>
            <span className="font-mono-num font-bold text-white text-sm sm:text-base">
              {formatClock(clock)}
            </span>
            <span className="text-slate-600" aria-hidden="true">|</span>
            <span className="font-semibold text-slate-100 whitespace-nowrap">
              {isTwoPointTry
                ? '2-PT TRY'
                : `${getDownOrdinal(down)} & ${isGoalToGo ? 'Goal' : yardsToGo}`}
            </span>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
            <span className="text-slate-300 font-mono-num hidden sm:inline whitespace-nowrap">
              {formatYardLine(ballX)}
            </span>
            <span className="text-slate-600 hidden md:inline" aria-hidden="true">·</span>
            <span className="text-xs text-slate-400 hidden md:inline whitespace-nowrap">
              Battle for {targetTerritoryName}
            </span>
          </div>

          {/* Utility Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTouchControlsEnabled((v) => !v);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                touchControlsEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-300'
                  : 'bg-[#141F32] border-white/10 text-slate-300 hover:text-white'
              }`}
              title="Toggle on-screen Android touch gamepad controls"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>{touchControlsEnabled ? 'Touch Pad: On' : 'Touch Pad'}</span>
            </button>

            <button
              type="button"
              onClick={toggleCameraMode}
              className="px-3 py-1.5 rounded-md text-xs font-medium border bg-[#141F32] border-sky-400/35 text-sky-200 hover:text-white hover:border-sky-400/70 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
              title="Toggle 3D camera angle (V)"
            >
              <Video className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">
                {cameraMode === 'BEHIND_QB' ? '3D Madden Cam [V]' : '3D Broadcast [V]'}
              </span>
              <span className="sm:hidden">{cameraMode === 'BEHIND_QB' ? 'Cam' : 'Wide'}</span>
            </button>

            {phase !== 'GAME_OVER' && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowSimMenu((v) => !v);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  showSimMenu
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-amber-500/15 border-amber-500/45 text-amber-300 hover:bg-amber-500/25 hover:text-amber-200'
                }`}
                title="Simulate the current drive, quarter, or rest of the match"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>Sim Game</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSimDefenseMode((v) => !v);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                simDefenseMode
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                  : 'bg-[#141F32] border-white/10 text-slate-300 hover:text-white'
              }`}
              title="Automatically simulate defensive drives to play offense-only pace"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>{simDefenseMode ? 'Auto-Sim Def: On' : 'Play Defense'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="p-2 rounded-md bg-[#141F32] border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
              aria-label={muted ? 'Unmute stadium audio' : 'Mute stadium audio'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onForfeit();
              }}
              className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-400 hover:text-white border border-white/10 hover:border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Exit Match
            </button>
          </div>
        </div>
      </header>

      {/* Main Broadcast Field Viewport */}
      <main className="flex-1 flex flex-col justify-center max-w-[1360px] w-full mx-auto px-4 lg:px-6 py-4 gap-3">
        {(playerEffects.length > 0 || opponentEffects.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-[#101827] border border-white/10 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {playerEffects.map((act) => {
                const def = POWER_EFFECT_MAP[act.effectId];
                if (!def) return null;
                const isUp = def.kind === 'POWER_UP';
                return (
                  <span
                    key={`p-fx-${act.effectId}`}
                    className={`px-2 py-0.5 rounded font-semibold border ${
                      isUp
                        ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                        : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    {playerTeam.abbr} {isUp ? '▲' : '▼'} {def.name} ({def.summary})
                  </span>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {opponentEffects.map((act) => {
                const def = POWER_EFFECT_MAP[act.effectId];
                if (!def) return null;
                const isUp = def.kind === 'POWER_UP';
                return (
                  <span
                    key={`o-fx-${act.effectId}`}
                    className={`px-2 py-0.5 rounded font-semibold border ${
                      isUp
                        ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                        : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    {opponentTeam.abbr} {isUp ? '▲' : '▼'} {def.name} ({def.summary})
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="relative rounded-xl overflow-hidden border border-white/15 bg-[#0B1526] shadow-2xl">
          <div
            ref={viewport3DRef}
            onClick={handleViewportClick}
            className="w-full h-[56vh] min-h-[360px] max-h-[580px] sm:h-[520px] lg:h-[580px] block cursor-crosshair select-none touch-none"
          />

          {/* Android / Mobile On-Screen Virtual Joystick & Action Buttons */}
          {touchControlsEnabled && (
            <AndroidTouchControls
              phase={phase}
              possession={possession}
              isIntReturn={isIntReturnActive}
              isQbWithBall={isQbWithBall}
              specialTeamsLabel={
                selectedOffPlay.id === 'field_goal' && possession === 'PLAYER'
                  ? 'FG'
                  : selectedOffPlay.id === 'punt' && possession === 'PLAYER'
                    ? 'PUNT'
                    : null
              }
              staminaPct={staminaPct}
              onAxisChange={(x, y) => {
                touchAxisRef.current = { x, y };
              }}
              onSprintChange={(sprinting) => {
                touchSprintRef.current = sprinting;
              }}
              onSnap={snapBall}
              onKick={executeKick}
              onThrow={throwToReceiver}
              onSpecialMove={triggerSpecialMove}
            />
          )}

          {/* Madden Top-Left Active Play Call / Live Pick-6 Return Indicator */}
          {phase !== 'GAME_OVER' && (
            <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 bg-[#070C16]/88 border border-white/15 rounded-md px-3 py-1.5 shadow-lg">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: isIntReturnActive
                    ? possession === 'OPPONENT'
                      ? '#10B981'
                      : '#EF4444'
                    : possession === 'PLAYER'
                      ? '#FACC15'
                      : '#38BDF8',
                }}
              />
              {isIntReturnActive ? (
                <>
                  <span className="text-[11px] font-bold tracking-wider uppercase text-emerald-400">
                    {possession === 'OPPONENT' ? 'PICK-6 RETURN' : 'TURNOVER'}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="font-display text-sm font-bold tracking-wide text-white uppercase">
                    {possession === 'OPPONENT' ? 'RUN TO THE ENDZONE!' : 'TACKLE THE RETURNER!'}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
                    {possession === 'PLAYER' ? selectedOffPlay.formation : selectedDefPlay.formation ?? selectedDefPlay.style}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="font-display text-sm font-bold tracking-wide text-white uppercase">
                    {possession === 'PLAYER' ? selectedOffPlay.name : selectedDefPlay.name}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Madden Bottom-Center Broadcast Scorebug Strip */}
          {phase !== 'GAME_OVER' && phase !== 'PAT_CHOICE' && phase !== 'KICK_METER' && (
            <div className="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center px-2">
              <div className="flex items-center max-w-full bg-[#070C16]/92 border border-white/15 rounded-md overflow-hidden shadow-2xl text-[11px] sm:text-xs">
                <div className="hidden sm:flex items-center justify-center px-2 py-1 bg-[#0B111B] border-r border-white/15">
                  <BrandLogo size={24} rounded="md" className="border-amber-400/40" />
                </div>
                <div
                  className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 font-display font-extrabold text-xs sm:text-sm tracking-wide text-white"
                  style={{ backgroundColor: playerTeam.primaryColor }}
                >
                  <span>{playerTeam.abbr}</span>
                  <span className="font-mono-num text-sm sm:text-base">{playerScore}</span>
                </div>
                <div
                  className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 font-display font-extrabold text-xs sm:text-sm tracking-wide text-white border-r border-white/15"
                  style={{ backgroundColor: opponentTeam.primaryColor }}
                >
                  <span>{opponentTeam.abbr}</span>
                  <span className="font-mono-num text-sm sm:text-base">{opponentScore}</span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2.5 px-2 sm:px-3 py-1 sm:py-1.5 text-slate-200 font-semibold whitespace-nowrap">
                  <span className="text-amber-400 font-display font-bold text-xs sm:text-sm">
                    {quarter <= 4 ? `Q${quarter}` : 'OT'}
                  </span>
                  <span className="font-mono-num text-white">{formatClock(clock)}</span>
                  <span className="text-slate-600">|</span>
                  <span className="font-display font-bold tracking-wide text-amber-300 text-xs sm:text-sm uppercase">
                    {isTwoPointTry
                      ? '2-PT'
                      : `${getDownOrdinal(down)} & ${isGoalToGo ? 'GL' : yardsToGo}`}
                  </span>
                  <span className="hidden sm:inline text-slate-400 font-mono-num">
                    {formatYardLine(ballX)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Broadcast Big-Play Lower/Center Banner */}
          {banner && phase !== 'GAME_OVER' && (
            <div className="pointer-events-none absolute inset-x-0 top-12 flex justify-center px-4">
              <div
                className="px-6 py-2.5 rounded-lg bg-[#0B111B]/92 border border-white/15 shadow-xl text-center"
                style={{ borderBottom: `3px solid ${banner.accent}` }}
              >
                <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white leading-tight">
                  {banner.title}
                </div>
                <div className="text-xs sm:text-sm text-slate-300 mt-0.5">{banner.subtitle}</div>
              </div>
            </div>
          )}

          {/* Madden SuperSim Overlay Modal */}
          {showSimMenu && phase !== 'GAME_OVER' && (
            <div className="absolute inset-0 z-20 bg-[#0B111B]/86 flex items-center justify-center p-4">
              <div className="bg-[#121C2D] border border-white/15 rounded-xl p-6 max-w-md w-full shadow-2xl">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2.5">
                    <BrandLogo size={28} rounded="md" />
                    <h2 className="font-display text-2xl font-extrabold text-amber-400 tracking-wide uppercase">
                      SuperSim Match
                    </h2>
                  </div>
                  <span className="text-xs font-mono-num text-slate-300">
                    {playerTeam.abbr} {playerScore} – {opponentScore} {opponentTeam.abbr} · {quarter <= 4 ? `Q${quarter}` : 'OT'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mb-5">
                  Simulate forward using live team ratings and jump back in anytime, or finish the match immediately.
                </p>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => runSuperSim('END')}
                    className="w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>Sim to End of Game</span>
                    <span className="text-xs font-semibold opacity-80">Final Box Score</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => runSuperSim('QUARTER')}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#1A2840] hover:bg-[#233654] border border-white/10 text-white font-semibold text-sm transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>{quarter < 4 ? `Sim Rest of Q${quarter}` : 'Sim Rest of Quarter / OT'}</span>
                    <span className="text-xs text-slate-400">{quarter < 4 ? `Jump to Q${quarter + 1}` : 'Finish'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => runSuperSim('DRIVE')}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#1A2840] hover:bg-[#233654] border border-white/10 text-white font-semibold text-sm transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>Sim Current Drive</span>
                    <span className="text-xs text-slate-400">Next Possession</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowSimMenu(false);
                    }}
                    className="w-full py-2 px-4 mt-1 rounded-lg text-slate-400 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    Cancel — Return to Field
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Extra Point vs 2-Point Conversion Choice Overlay */}
          {phase === 'PAT_CHOICE' && (
            <div className="absolute inset-0 bg-[#0B111B]/82 flex items-center justify-center p-4">
              <div className="bg-[#121C2D] border border-white/15 rounded-xl p-6 max-w-md w-full text-center shadow-2xl">
                <h2 className="font-display text-3xl font-extrabold text-amber-400 tracking-wide">
                  TOUCHDOWN! POINT AFTER
                </h2>
                <p className="text-sm text-slate-300 mt-1 mb-5">
                  Kick the extra point for 1 or go for 2 from the 2-yard line.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setKickIsPAT(true);
                      setKickWind(Math.round((Math.random() * 8 - 4) * 10) / 10);
                      simRef.current.kickPos = 0.1;
                      simRef.current.kickDir = 1;
                      simRef.current.phase = 'KICK_METER';
                      setPhase('KICK_METER');
                    }}
                    className="py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors cursor-pointer"
                  >
                    Kick Extra Point (+1)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      prepareNextSnap('PLAYER', 108, 1, 110, true);
                    }}
                    className="py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
                  >
                    Go For 2 (+2)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Madden Kicking Meter Overlay */}
          {phase === 'KICK_METER' && (
            <div className="absolute inset-0 bg-[#0B111B]/82 flex items-center justify-center p-4">
              <div className="bg-[#121C2D] border border-white/15 rounded-xl p-6 max-w-md w-full text-center shadow-2xl">
                <div className="font-display text-2xl font-extrabold text-white tracking-wide">
                  {kickIsPAT ? 'EXTRA POINT ATTEMPT (33 YDS)' : `${fgDistanceYards}-YARD FIELD GOAL`}
                </div>
                <div className="text-xs text-slate-400 mt-1 mb-5 font-mono-num">
                  Wind: {kickWind === 0 ? 'Calm' : `${Math.abs(kickWind)} mph ${kickWind > 0 ? 'Right' : 'Left'}`}
                </div>

                {/* Kick Accuracy Bar */}
                <div className="relative h-10 rounded-lg bg-slate-900 border border-white/15 overflow-hidden mb-5">
                  {/* Sweet spot zone */}
                  <div
                    className="absolute top-0 bottom-0 bg-emerald-500/35 border-x-2 border-emerald-400"
                    style={{
                      left: `${clamp((0.5 - kickWind * 0.012 - (kickIsPAT ? 0.17 : clamp(0.19 - Math.max(0, fgDistanceYards - 35) * 0.0045, 0.06, 0.19))) * 100, 2, 90)}%`,
                      width: `${(kickIsPAT ? 0.34 : clamp(0.19 - Math.max(0, fgDistanceYards - 35) * 0.0045, 0.06, 0.19) * 2) * 100}%`,
                    }}
                  />
                  {/* Moving Needle */}
                  <div
                    className="absolute top-0 bottom-0 w-1.5 bg-amber-400 shadow-[0_0_12px_#FACC15]"
                    style={{ left: `calc(${kickNeedle * 100}% - 3px)` }}
                  />
                </div>

                <button
                  type="button"
                  onClick={executeKick}
                  className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  {touchControlsEnabled ? 'Tap to Kick Ball' : 'Kick Ball (Space)'}
                </button>
              </div>
            </div>
          )}

          {/* Post-Match Box Score Modal */}
          {phase === 'GAME_OVER' && finalResultRef.current && (
            <div className="absolute inset-0 bg-[#0B111B]/92 flex items-center justify-center p-4">
              <div className="bg-[#121C2D] border border-white/15 rounded-xl p-6 max-w-xl w-full shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-4">
                  <div>
                    <div className="text-xs text-slate-400">
                      Battle for {targetTerritoryName}
                    </div>
                    <h2 className="font-display text-3xl font-extrabold text-white tracking-wide mt-0.5">
                      {finalResultRef.current.won
                        ? `${playerTeam.city} Conquers ${targetTerritoryName}!`
                        : `${opponentTeam.city} Defends ${targetTerritoryName}`}
                    </h2>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="font-display text-3xl font-extrabold text-amber-400">
                      {playerScore} – {opponentScore}
                    </div>
                    <div className="text-xs text-slate-400">Final Score</div>
                  </div>
                </div>

                {/* Quarter-by-quarter box score */}
                <div className="grid grid-cols-6 gap-1 sm:gap-2 text-[11px] sm:text-xs font-mono-num bg-[#0B111B] rounded-lg p-2.5 sm:p-3 mb-4 text-center">
                  <div className="text-left text-slate-400 font-sans">Team</div>
                  <div className="text-slate-400">Q1</div>
                  <div className="text-slate-400">Q2</div>
                  <div className="text-slate-400">Q3</div>
                  <div className="text-slate-400">Q4</div>
                  <div className="text-amber-400 font-bold">FINAL</div>

                  <div className="text-left font-semibold text-white">{playerTeam.abbr}</div>
                  {statsRef.current.quarterScores.player.map((q, i) => (
                    <div key={`p-${i}`} className="text-slate-200">{q}</div>
                  ))}
                  <div className="font-bold text-white">{playerScore}</div>

                  <div className="text-left font-semibold text-slate-300">{opponentTeam.abbr}</div>
                  {statsRef.current.quarterScores.opponent.map((q, i) => (
                    <div key={`o-${i}`} className="text-slate-400">{q}</div>
                  ))}
                  <div className="font-bold text-slate-300">{opponentScore}</div>
                </div>

                {/* Stat Summary */}
                <div className="grid grid-cols-3 gap-3 text-center mb-5 text-xs">
                  <div className="bg-[#0E1624] border border-white/10 rounded-lg py-2.5 px-2">
                    <div className="text-slate-400">Pass Yards</div>
                    <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                      {statsRef.current.playerPassYards}
                    </div>
                  </div>
                  <div className="bg-[#0E1624] border border-white/10 rounded-lg py-2.5 px-2">
                    <div className="text-slate-400">Rush Yards</div>
                    <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                      {statsRef.current.playerRushYards}
                    </div>
                  </div>
                  <div className="bg-[#0E1624] border border-white/10 rounded-lg py-2.5 px-2">
                    <div className="text-slate-400">War Chest</div>
                    <div className="font-mono-num text-lg font-bold text-amber-400 mt-0.5">
                      +{finalResultRef.current.warChestEarned}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/35 rounded-lg px-3 py-2 mb-3">
                  {finalResultRef.current.won
                    ? `${opponentTeam.city} ${opponentTeam.name} lost — their whole roster enters NFL Free Agency!`
                    : `${playerTeam.city} ${playerTeam.name} lost — their whole roster enters NFL Free Agency!`}
                </div>

                {finalResultRef.current.won && finalResultRef.current.bonusAnnexations > 0 && (
                  <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2 mb-4">
                    Domination Bonus earned: You may annex {finalResultRef.current.bonusAnnexations} additional adjacent territory on the US War Map!
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playAnnex();
                    if (finalResultRef.current) {
                      onFinishMatch({
                        ...finalResultRef.current,
                        attackerTeamId: playerTeam.id,
                      });
                    }
                  }}
                  className="w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  {finalResultRef.current.won
                    ? 'Annex Territory & Return to Map'
                    : 'Return to War Map'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Playbook & Live Controls Console */}
        <section className="bg-[#111A2B] border border-white/10 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <span className="font-display text-lg font-bold tracking-wide text-white">
                {isIntReturnActive
                  ? possession === 'OPPONENT'
                    ? 'Pick-6 Return!'
                    : 'Stop The Pick-6!'
                  : possession === 'PLAYER'
                    ? 'Offensive Playbook'
                    : 'Defensive Schemes'}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-400">
                {touchControlsEnabled
                  ? isIntReturnActive
                    ? possession === 'OPPONENT'
                      ? 'Thumbstick run · Tap Sprint, Juke, Spin & Dive'
                      : 'Thumbstick chase · Tap Switch, Hit Stick & Dive'
                    : possession === 'PLAYER'
                      ? 'Thumbstick move · Tap WR icons to pass · Sprint, Juke & Spin'
                      : 'Thumbstick move · Tap Switch, Hit Stick, Dive & Swat'
                  : isIntReturnActive
                    ? possession === 'OPPONENT'
                      ? 'WASD/Arrows run · Space sprint · E juke · Q spin · F stiff arm · Z slide · C dive · V cam'
                      : 'WASD/Arrows chase · X/Tab switch · Space dive · E hit stick · V cam'
                    : possession === 'PLAYER'
                      ? 'WASD/Arrows move · 1–4 pass · R pump · Space sprint · E juke · Q spin · F stiff arm · Z slide · C dive · V cam'
                      : 'WASD/Arrows move · X/Tab switch · Space dive · E hit stick · F swat · V cam'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {/* Stamina & Juke Meters during live play */}
              {((possession === 'PLAYER' && !isIntReturnActive) ||
                (possession === 'OPPONENT' && isIntReturnActive)) && (
                <div className="hidden sm:flex items-center gap-3 text-xs text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>Sprint</span>
                    <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-400 transition-all duration-100"
                        style={{ width: `${staminaPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span>Moves</span>
                    <div className="w-14 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-400 transition-all duration-100"
                        style={{ width: `${jukeReadyPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {phase === 'PRE_SNAP' && possession === 'OPPONENT' && (
                <button
                  type="button"
                  onClick={simulateOpponentDrive}
                  className="px-3.5 py-2 rounded-lg bg-[#1A2840] hover:bg-[#233554] text-slate-200 text-xs font-semibold border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>Sim Drive</span>
                </button>
              )}

              {phase === 'PRE_SNAP' && (
                <button
                  type="button"
                  onClick={snapBall}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {selectedOffPlay.id === 'field_goal' && possession === 'PLAYER'
                    ? 'Kick Field Goal'
                    : selectedOffPlay.id === 'punt' && possession === 'PLAYER'
                      ? 'Punt Ball'
                      : 'Snap Ball (Space)'}
                </button>
              )}

              {phase === 'LIVE' && possession === 'PLAYER' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['1', '2', '3', '4'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => throwToReceiver(k)}
                      className="px-2.5 py-1.5 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-xs font-bold font-mono-num cursor-pointer"
                    >
                      Pass [{k}]
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('PUMP_FAKE')}
                    className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Pump [R]
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('JUKE')}
                    className="px-2.5 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    Juke [E]
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('SPIN')}
                    className="px-2.5 py-1.5 rounded-md bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/40 text-purple-200 text-xs font-bold cursor-pointer"
                  >
                    Spin [Q]
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('STIFF_ARM')}
                    className="px-2.5 py-1.5 rounded-md bg-orange-500/20 hover:bg-orange-500/35 border border-orange-400/40 text-orange-200 text-xs font-bold cursor-pointer"
                  >
                    Stiff Arm [F]
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('OFF_DIVE')}
                    className="px-2.5 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-xs font-bold cursor-pointer"
                  >
                    Dive [C]
                  </button>
                </div>
              )}

              {phase === 'LIVE' && possession === 'OPPONENT' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('SWITCH_DEF')}
                    className="px-2.5 py-1.5 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer"
                  >
                    Switch [X]
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('DIVE')}
                    className="px-2.5 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    Dive [Space]
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('HIT_STICK')}
                    className="px-2.5 py-1.5 rounded-md bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-xs font-bold cursor-pointer"
                  >
                    Hit Stick [E]
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSpecialMove('SWAT')}
                    className="px-2.5 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-xs font-bold cursor-pointer"
                  >
                    Swat [F]
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Playbook Category Filter Tabs + Selected Play Summary */}
          {possession === 'PLAYER' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: `All Plays (${OFFENSIVE_PLAYBOOK.filter((p) => !isTwoPointTry || p.category !== 'SPECIAL').length})` },
                      { id: 'RUN', label: `Run (${OFFENSIVE_PLAYBOOK.filter((p) => p.subCategory === 'RUN').length})` },
                      { id: 'SHORT_PASS', label: `Short Pass (${OFFENSIVE_PLAYBOOK.filter((p) => p.subCategory === 'SHORT_PASS').length})` },
                      { id: 'DEEP_PASS', label: `Deep & PA (${OFFENSIVE_PLAYBOOK.filter((p) => p.subCategory === 'DEEP_PASS').length})` },
                      ...(!isTwoPointTry
                        ? [{ id: 'SPECIAL' as const, label: 'Special (2)' }]
                        : []),
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setOffPlayFilter(tab.id);
                      }}
                      className={`px-3 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        offPlayFilter === tab.id
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#0C1320] text-slate-300 border-white/10 hover:text-white hover:border-white/25'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="text-xs text-slate-300 truncate max-w-full">
                  <span className="font-semibold text-amber-400">{selectedOffPlay.name}</span>
                  <span className="text-slate-500 mx-1.5">·</span>
                  <span className="text-slate-400">{selectedOffPlay.description}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 max-h-[212px] overflow-y-auto pr-1">
                {OFFENSIVE_PLAYBOOK.filter((p) => {
                  if (isTwoPointTry && p.category === 'SPECIAL') return false;
                  if (offPlayFilter === 'ALL') return true;
                  return (p.subCategory ?? p.category) === offPlayFilter;
                }).map((play) => {
                  const isSelected = selectedOffPlay.id === play.id;
                  return (
                    <button
                      key={play.id}
                      type="button"
                      disabled={phase !== 'PRE_SNAP'}
                      onClick={() => handleSelectOffPlay(play)}
                      className={`flex items-center gap-2.5 p-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-55 ${
                        isSelected
                          ? 'bg-amber-500/12 border-amber-400/75 text-white'
                          : 'bg-[#0C1320] border-white/10 text-slate-300 hover:border-white/25 hover:bg-[#141F33]'
                      }`}
                    >
                      <PlayDiagramMini play={play} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{play.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {play.category === 'SPECIAL'
                            ? play.id === 'field_goal'
                              ? `${fgDistanceYards} yd att`
                              : 'Flip field'
                            : play.formation}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: `All Defense (${DEFENSIVE_PLAYBOOK.length})` },
                      { id: 'ZONE', label: `Zone (${DEFENSIVE_PLAYBOOK.filter((p) => p.style === 'ZONE').length})` },
                      { id: 'MAN', label: `Man (${DEFENSIVE_PLAYBOOK.filter((p) => p.style === 'MAN').length})` },
                      {
                        id: 'BLITZ',
                        label: `Blitz & Goal (${DEFENSIVE_PLAYBOOK.filter((p) => p.style === 'BLITZ' || p.style === 'GOALLINE').length})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setDefPlayFilter(tab.id);
                      }}
                      className={`px-3 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        defPlayFilter === tab.id
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-[#0C1320] text-slate-300 border-white/10 hover:text-white hover:border-white/25'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="text-xs text-slate-300 truncate max-w-full">
                  <span className="font-semibold text-sky-400">{selectedDefPlay.name}</span>
                  <span className="text-slate-500 mx-1.5">·</span>
                  <span className="text-slate-400">{selectedDefPlay.description}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-[212px] overflow-y-auto pr-1">
                {DEFENSIVE_PLAYBOOK.filter((p) => {
                  if (defPlayFilter === 'ALL') return true;
                  if (defPlayFilter === 'BLITZ') return p.style === 'BLITZ' || p.style === 'GOALLINE';
                  return p.style === defPlayFilter;
                }).map((play) => {
                  const isSelected = selectedDefPlay.id === play.id;
                  return (
                    <button
                      key={play.id}
                      type="button"
                      disabled={phase !== 'PRE_SNAP'}
                      onClick={() => handleSelectDefPlay(play)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-55 ${
                        isSelected
                          ? 'bg-sky-500/15 border-sky-400/75 text-white'
                          : 'bg-[#0C1320] border-white/10 text-slate-300 hover:border-white/25 hover:bg-[#141F33]'
                      }`}
                    >
                      <DefPlayDiagramMini play={play} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{play.name}</div>
                        <div className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                          <Shield className="w-3 h-3 text-sky-400 shrink-0" />
                          <span>{play.formation ?? play.style}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
