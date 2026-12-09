import React from 'react';

interface AgentEmblemProps {
  role: 'BULL' | 'BEAR' | 'RISK' | 'JUDGE';
  active?: boolean;
  size?: 'sm' | 'md';
}

export const AgentEmblem: React.FC<AgentEmblemProps> = ({ role, active = false, size = 'md' }) => {
  const dim = size === 'sm' ? 'w-7 h-7' : 'w-9 h-9';
  const svgDim = size === 'sm' ? 14 : 17;

  const palette = {
    BULL: {
      bg: 'bg-[#687A52]/10',
      border: active ? 'border-[#687A52]' : 'border-[#687A52]/35',
      stroke: '#687A52',
    },
    BEAR: {
      bg: 'bg-[#A35241]/10',
      border: active ? 'border-[#A35241]' : 'border-[#A35241]/35',
      stroke: '#A35241',
    },
    RISK: {
      bg: 'bg-[#A69D8C]/15',
      border: active ? 'border-[#8B8170]' : 'border-[#A69D8C]/50',
      stroke: '#7D7465',
    },
    JUDGE: {
      bg: 'bg-[#252821]/6',
      border: active ? 'border-[#252821]' : 'border-[#D9D9D0]',
      stroke: '#252821',
    },
  }[role];

  return (
    <div
      className={`${dim} rounded-[10px] ${palette.bg} border ${palette.border} flex items-center justify-center shrink-0 transition-colors`}
    >
      {role === 'BULL' && (
        <svg width={svgDim} height={svgDim} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 17L10 11L14 15L20 7M20 7H14.5M20 7V12.5"
            stroke={palette.stroke}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {role === 'BEAR' && (
        <svg width={svgDim} height={svgDim} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 7L10 13L14 9L20 17M20 17H14.5M20 17V11.5"
            stroke={palette.stroke}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {role === 'RISK' && (
        <svg width={svgDim} height={svgDim} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3L4 7V12C4 16.5 7.4 20.4 12 21.5C16.6 20.4 20 16.5 20 12V7L12 3Z"
            stroke={palette.stroke}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M12 8.5V12.5M12 15.5H12.01" stroke={palette.stroke} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      )}
      {role === 'JUDGE' && (
        <svg width={svgDim} height={svgDim} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 4V20M5 8H19M7 8L4.5 14H9.5L7 8ZM17 8L14.5 14H19.5L17 8ZM8 20H16"
            stroke={palette.stroke}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
};
