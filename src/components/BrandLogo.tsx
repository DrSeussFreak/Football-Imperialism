import React, { useState } from 'react';

const LOGO_SRC = '/src/assets/images/gridiron_empire_logo_1797133105835.jpg';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 40, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        className={`shrink-0 ${className}`}
        aria-label="Football Imperialism emblem"
      >
        <path
          d="M24 3 L42 10 L42 24 C42 34.5 34.2 42 24 45.5 C13.8 42 6 34.5 6 24 L6 10 Z"
          fill="#0B111B"
          stroke="#EAB308"
          strokeWidth="2.5"
        />
        <ellipse cx="24" cy="25" rx="8" ry="12" fill="#EAB308" />
        <line x1="24" y1="18" x2="24" y2="32" stroke="#0B111B" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <img
      src={LOGO_SRC}
      alt="Football Imperialism crest logo"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-lg object-cover border border-amber-400/25 ${className}`}
      style={{ width: size, height: size }}
    />
  );
};
