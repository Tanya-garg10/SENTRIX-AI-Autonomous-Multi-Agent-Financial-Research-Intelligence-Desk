import React from 'react';

interface SkeletonRowsProps {
  rows?: number;
}

export const SkeletonRows: React.FC<SkeletonRowsProps> = ({ rows = 3 }) => {
  return (
    <div className="space-y-2.5 py-2" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-3 rounded sx-skeleton"
          style={{ width: `${92 - i * 11}%` }}
        />
      ))}
    </div>
  );
};
