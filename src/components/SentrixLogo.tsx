import React from 'react';

interface SentrixLogoProps {
  compact?: boolean;
}

export const SentrixLogo: React.FC<SentrixLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="w-8 h-8 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] flex items-center justify-center shrink-0">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="3.5"
            y="3.5"
            width="17"
            height="17"
            rx="3"
            stroke="#252821"
            strokeWidth="1.5"
          />
          <path
            d="M7.5 14.5L10.75 11.25L13.5 13.75L16.75 9.25"
            stroke="#687A52"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 17H16.5"
            stroke="#A69D8C"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <span className="font-serif-editorial text-[18px] font-semibold tracking-tight text-[#252821] block leading-none">
            SENTRIX AI
          </span>
          <span className="text-[10px] font-support tracking-[0.12em] text-[#5E6157] uppercase block mt-1 leading-none">
            Research Desk
          </span>
        </div>
      )}
    </div>
  );
};
