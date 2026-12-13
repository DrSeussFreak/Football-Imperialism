import React from 'react';
import { NFLTeam } from '../types/game';

interface TeamCrestProps {
  team: NFLTeam;
  size?: number;
  className?: string;
}

/**
 * Crisp geometric athletic shield crest for each NFL franchise.
 * Renders cleanly at any scale with zero external image dependencies.
 */
export const TeamCrest: React.FC<TeamCrestProps> = ({ team, size = 36, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className={`shrink-0 ${className}`}
      aria-label={`${team.city} ${team.name} crest`}
    >
      {/* Outer athletic shield */}
      <path
        d="M20 2 L35 7.5 L35 20 C35 29.2 28.4 35.4 20 38.5 C11.6 35.4 5 29.2 5 20 L5 7.5 Z"
        fill={team.primaryColor}
        stroke={team.secondaryColor}
        strokeWidth="2.4"
      />
      {/* Diagonal athletic stripe */}
      <path
        d="M8.5 10.5 L31.5 10.5 L31.5 13.8 L8.5 13.8 Z"
        fill={team.secondaryColor}
        opacity="0.9"
      />
      {/* Crisp abbreviation */}
      <text
        x="20"
        y="26.5"
        textAnchor="middle"
        fill={team.textColor}
        fontFamily="Barlow Condensed, system-ui, sans-serif"
        fontWeight="800"
        fontSize={team.abbr.length > 2 ? '12.5' : '14'}
        letterSpacing="0.04em"
      >
        {team.abbr}
      </text>
    </svg>
  );
};
