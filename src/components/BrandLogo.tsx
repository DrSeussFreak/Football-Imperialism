import React, { useState } from 'react';
import brandLogoImg from '../assets/images/football_imperialism_logo_1797259637867.jpg';

export const BRAND_LOGO_SRC = brandLogoImg;

interface BrandLogoProps {
  size?: number;
  rounded?: 'md' | 'lg' | 'xl' | 'full';
  className?: string;
}

const RADIUS_CLASS: Record<NonNullable<BrandLogoProps['rounded']>, string> = {
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  full: 'rounded-full',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 40,
  rounded = 'lg',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const radius = RADIUS_CLASS[rounded];

  if (failed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className={`shrink-0 ${radius} ${className}`}
        aria-label="Football Imperialism emblem"
      >
        <rect width="64" height="64" rx="12" fill="#0B111B" />
        {/* Imperial Crown */}
        <path
          d="M21 18 L24 9 L30 14 L32 7 L34 14 L40 9 L43 18 Z"
          fill="#EAB308"
          stroke="#FDE047"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Heraldic Shield */}
        <path
          d="M14 20 L50 20 L50 36 C50 47.5 41.5 55 32 58.5 C22.5 55 14 47.5 14 36 Z"
          fill="#111A2B"
          stroke="#EAB308"
          strokeWidth="2.6"
        />
        {/* Sculpted American Football */}
        <ellipse
          cx="32"
          cy="37"
          rx="9"
          ry="13"
          transform="rotate(28 32 37)"
          fill="#1E293B"
          stroke="#EAB308"
          strokeWidth="2"
        />
        <line
          x1="28.5"
          y1="31"
          x2="35.5"
          y2="43"
          stroke="#FACC15"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <img
      src={BRAND_LOGO_SRC}
      alt="Football Imperialism crowned shield logo"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`shrink-0 ${radius} object-cover border border-amber-400/35 shadow-sm bg-[#0B111B] ${className}`}
      style={{ width: size, height: size }}
    />
  );
};
