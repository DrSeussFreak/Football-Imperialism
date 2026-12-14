import React, { useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { CampaignState, NFLTeam } from '../types/game';
import { soundEngine } from '../utils/soundEngine';
import { BrandLogo } from './BrandLogo';
import { TeamCrest } from './TeamCrest';
import trophyImg from '../assets/images/trophy_imperial_cup_1797132573396.jpg';

const TROPHY_IMG = trophyImg;

interface VictoryModalProps {
  campaign: CampaignState;
  playerTeam: NFLTeam;
  isVictory: boolean;
  onStartNew: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  campaign,
  playerTeam,
  isVictory,
  onStartNew,
}) => {
  const [imgErr, setImgErr] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-[#0B111B]/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121C2D] border border-amber-400/35 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-12">
        {/* Left Trophy Showcase */}
        <div className="md:col-span-5 relative bg-[#0B111B] flex items-center justify-center min-h-[240px]">
          {!imgErr ? (
            <img
              src={TROPHY_IMG}
              alt="Football Imperialism Championship Trophy"
              referrerPolicy="no-referrer"
              onError={() => setImgErr(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="p-8 flex flex-col items-center justify-center text-amber-400">
              <Trophy className="w-16 h-16 mb-3" />
              <span className="font-display text-xl font-bold text-white">IMPERIAL CUP</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#121C2D] via-transparent to-transparent md:bg-gradient-to-r md:from-transparent md:to-[#121C2D]" />
          <div className="absolute top-3.5 left-3.5 z-10 flex items-center gap-2 bg-[#0B111B]/85 backdrop-blur-sm border border-amber-400/35 rounded-lg px-2 py-1.5 shadow-lg">
            <BrandLogo size={28} rounded="md" />
            <span className="font-display text-xs font-bold tracking-wider text-amber-300">
              FOOTBALL IMPERIALISM
            </span>
          </div>
        </div>

        {/* Right Campaign Verdict */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <TeamCrest team={playerTeam} size={42} />
              <div>
                <div className="text-xs font-semibold text-amber-400">
                  {isVictory ? 'Total Continental Conquest' : 'Empire Fallen'}
                </div>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-wide leading-none mt-0.5">
                  {isVictory
                    ? `${playerTeam.city} Rules the Map`
                    : `${playerTeam.name} Eliminated`}
                </h2>
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              {isVictory
                ? `In ${campaign.week} weeks of gridiron warfare, the ${playerTeam.city} ${playerTeam.name} united all 50 US states and NFL territories under one banner.`
                : `Your empire fell in Week ${campaign.week} after losing your final territory. Regroup and launch a new bid for continental supremacy.`}
            </p>

            <div className="grid grid-cols-3 gap-3 mb-6 text-center">
              <div className="bg-[#0B111B] border border-white/10 rounded-lg py-3 px-2">
                <div className="text-[11px] text-slate-400">Record</div>
                <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                  {campaign.wins}–{campaign.losses}
                </div>
              </div>
              <div className="bg-[#0B111B] border border-white/10 rounded-lg py-3 px-2">
                <div className="text-[11px] text-slate-400">Weeks</div>
                <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                  {campaign.week}
                </div>
              </div>
              <div className="bg-[#0B111B] border border-white/10 rounded-lg py-3 px-2">
                <div className="text-[11px] text-slate-400">Point Diff</div>
                <div className="font-mono-num text-lg font-bold text-amber-400 mt-0.5">
                  {campaign.pointsFor - campaign.pointsAgainst >= 0 ? '+' : ''}
                  {campaign.pointsFor - campaign.pointsAgainst}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onStartNew();
            }}
            className="w-full py-3 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Start New Campaign</span>
          </button>
        </div>
      </div>
    </div>
  );
};
