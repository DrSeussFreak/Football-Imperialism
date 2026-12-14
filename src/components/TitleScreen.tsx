import React, { useMemo, useState } from 'react';
import { ChevronRight, Play, RotateCcw, Search } from 'lucide-react';
import { NFL_TEAMS } from '../data/nflTeams';
import { CampaignState, Conference, Difficulty, NFLTeam, QuarterLength } from '../types/game';
import { soundEngine } from '../utils/soundEngine';
import { BrandLogo } from './BrandLogo';
import { TeamCrest } from './TeamCrest';
import heroStadiumImg from '../assets/images/hero_stadium_night_1797132572710.jpg';

const HERO_STADIUM_IMG = heroStadiumImg;

interface TitleScreenProps {
  savedCampaign: CampaignState | null;
  onStartNewCampaign: (teamId: string, difficulty: Difficulty, quarterLength: QuarterLength) => void;
  onResumeCampaign: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedCampaign,
  onStartNewCampaign,
  onResumeCampaign,
}) => {
  const [selectedTeamId, setSelectedTeamId] = useState<string>('KC');
  const [confFilter, setConfFilter] = useState<'ALL' | Conference>('ALL');
  const [search, setSearch] = useState<string>('');
  const [difficulty, setDifficulty] = useState<Difficulty>('PRO');
  const [quarterLength, setQuarterLength] = useState<QuarterLength>(75);
  const [imgError, setImgError] = useState(false);

  const selectedTeam: NFLTeam = useMemo(
    () => NFL_TEAMS.find((t) => t.id === selectedTeamId) ?? NFL_TEAMS[0],
    [selectedTeamId]
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return NFL_TEAMS.filter((t) => {
      if (confFilter !== 'ALL' && t.conference !== confFilter) return false;
      if (!q) return true;
      return (
        t.city.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.abbr.toLowerCase().includes(q)
      );
    }).sort((a, b) => b.ovr - a.ovr);
  }, [confFilter, search]);

  const savedTeam = savedCampaign
    ? NFL_TEAMS.find((t) => t.id === savedCampaign.playerTeamId)
    : null;
  const savedTerritoriesCount = savedCampaign
    ? Object.values(savedCampaign.ownership).filter((id) => id === savedCampaign.playerTeamId).length
    : 0;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#0B111B] text-slate-100 flex flex-col">
      {/* Cinematic Hero Header with Night Stadium Backdrop */}
      <section className="relative overflow-hidden border-b border-white/10">
        {!imgError ? (
          <img
            src={HERO_STADIUM_IMG}
            alt="Illuminated American football stadium at night"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-45"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F291E] via-[#0B111B] to-[#111E33]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B111B] via-[#0B111B]/72 to-[#0B111B]/55" />

        <div className="relative max-w-[1320px] mx-auto px-4 sm:px-6 py-7 sm:py-10 lg:py-12 flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8">
          <div className="max-w-2xl flex items-start gap-4 sm:gap-5 min-w-0">
            <BrandLogo size={88} className="shadow-2xl border-amber-400/40 hidden sm:block" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-amber-400 tracking-wide mb-1.5">
                Playable 3D Gridiron · US Territory Conquest
              </div>
              <div className="flex items-center gap-3 min-w-0">
                <BrandLogo size={48} className="sm:hidden border-amber-400/40" />
                <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-[0.98] [text-wrap:balance] min-w-0">
                  FOOTBALL IMPERIALISM
                </h1>
              </div>
              <p className="text-slate-300 text-sm sm:text-base mt-2.5 sm:mt-3 max-w-xl leading-relaxed">
                Control all 32 NFL franchises at once on a live US conquest map. Switch teams anytime, play 3D Madden-style border battles, claim empty states for Free Agency picks, and watch every losing team&apos;s roster enter Free Agency.
              </p>
            </div>
          </div>

          {savedCampaign && savedTeam && (
            <div className="bg-[#111A2B]/95 border border-amber-400/35 rounded-xl p-4 sm:min-w-[320px] shadow-xl">
              <div className="text-xs text-amber-400 font-medium mb-2">Saved Campaign Ready</div>
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <TeamCrest team={savedTeam} size={40} />
                  <div>
                    <div className="font-display text-xl font-bold text-white leading-tight">
                      {savedTeam.city} {savedTeam.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      Week {savedCampaign.week} · {savedTerritoriesCount}/{Object.keys(savedCampaign.ownership).length} Regions · {savedCampaign.wins}-{savedCampaign.losses}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onResumeCampaign();
                  }}
                  className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Franchise Selection & Campaign Setup Workspace */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start min-w-0">
        {/* Left 8 Cols: 32 NFL Franchises Selector */}
        <section className="lg:col-span-8 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold text-white tracking-wide">
                Choose Starting Team (Control All 32 Anytime)
              </h2>
              <p className="text-xs text-slate-400">
                Pick which franchise to command first—you can switch and control every NFL team on the map at once.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Conference Segmented Filter */}
              <div className="flex items-center gap-1 p-1 bg-[#131C2D] border border-white/10 rounded-lg">
                {(['ALL', 'AFC', 'NFC'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setConfFilter(tab);
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      confFilter === tab
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab === 'ALL' ? 'All 32' : tab}
                  </button>
                ))}
              </div>

              {/* Search Input */}
              <div className="relative flex-1 sm:flex-none">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter team..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-[#131C2D] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60 w-full sm:w-40"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {filteredTeams.map((team) => {
              const isSelected = team.id === selectedTeamId;
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSelectedTeamId(team.id);
                  }}
                  className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#172338] border-amber-400 shadow-[0_0_0_1px_rgba(250,204,21,0.35)]'
                      : 'bg-[#101827] border-white/10 hover:border-white/25 hover:bg-[#141F33]'
                  }`}
                >
                  <TeamCrest team={team} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white truncate">{team.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {team.city} · <span className="font-mono-num text-amber-300">{team.ovr}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right 4 Cols: Selected Franchise Briefing & Launch Settings */}
        <aside className="lg:col-span-4 bg-[#111A2B] border border-white/10 rounded-xl p-6 lg:sticky lg:top-6">
          <div className="flex items-center gap-3.5 pb-5 border-b border-white/10">
            <TeamCrest team={selectedTeam} size={52} />
            <div>
              <div className="text-xs text-slate-400">
                {selectedTeam.conference} {selectedTeam.division} · {selectedTeam.stadium}
              </div>
              <h3 className="font-display text-3xl font-extrabold text-white tracking-wide leading-tight">
                {selectedTeam.city} {selectedTeam.name}
              </h3>
            </div>
          </div>

          {/* Ratings */}
          <div className="grid grid-cols-4 gap-2 py-5 border-b border-white/10 text-center">
            <div>
              <div className="text-[11px] text-slate-400">OVR</div>
              <div className="font-display text-2xl font-extrabold text-amber-400 font-mono-num">
                {selectedTeam.ovr}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">OFF</div>
              <div className="font-display text-2xl font-bold text-white font-mono-num">
                {selectedTeam.offense}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">DEF</div>
              <div className="font-display text-2xl font-bold text-white font-mono-num">
                {selectedTeam.defense}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">SPD</div>
              <div className="font-display text-2xl font-bold text-white font-mono-num">
                {selectedTeam.speed}
              </div>
            </div>
          </div>

          {/* Key Roster Stars */}
          <div className="py-4 border-b border-white/10 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-400">Quarterback</span>
              <span className="font-semibold text-white">{selectedTeam.stars.qb}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Running Back</span>
              <span className="font-semibold text-white">{selectedTeam.stars.rb}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Top Receiver</span>
              <span className="font-semibold text-white">{selectedTeam.stars.wr}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Defensive Anchor</span>
              <span className="font-semibold text-white">{selectedTeam.stars.def}</span>
            </div>
          </div>

          {/* Campaign Settings */}
          <div className="py-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Match Difficulty
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0B111B] rounded-lg border border-white/10">
                {(
                  [
                    { id: 'ROOKIE', label: 'Rookie' },
                    { id: 'PRO', label: 'Pro' },
                    { id: 'ALL_MADDEN', label: 'All-Madden' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setDifficulty(d.id);
                    }}
                    className={`py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      difficulty === d.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Quarter Length
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0B111B] rounded-lg border border-white/10">
                {(
                  [
                    { val: 45 as QuarterLength, label: '0:45 Blitz' },
                    { val: 75 as QuarterLength, label: '1:15 Std' },
                    { val: 120 as QuarterLength, label: '2:00 Full' },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.val}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setQuarterLength(q.val);
                    }}
                    className={`py-1.5 rounded-md text-xs font-semibold font-mono-num transition-colors whitespace-nowrap cursor-pointer ${
                      quarterLength === q.val
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playAnnex();
              onStartNewCampaign(selectedTeamId, difficulty, quarterLength);
            }}
            className="w-full py-3.5 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Launch Imperialism Campaign</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </aside>
      </main>
    </div>
  );
};
