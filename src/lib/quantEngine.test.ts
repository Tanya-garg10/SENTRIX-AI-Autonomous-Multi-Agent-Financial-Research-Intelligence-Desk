import { describe, expect, it } from 'vitest';
import { calculateBrierScore, computeQuantMetrics } from './quantEngine.ts';
import { makeLinearSeries, makePricePoint } from './testFixtures.ts';

describe('computeQuantMetrics', () => {
  it('returns zeroed metrics for an empty series', () => {
    const m = computeQuantMetrics([]);
    expect(m.latestClose).toBe(0);
    expect(m.return30dPct).toBe(0);
    expect(m.maxDrawdownPct).toBe(0);
    expect(m.volumeSpikeRatio).toBe(1);
  });

  it('computes returns for a steadily rising series', () => {
    // 40 points, +0.5/day from 100 -> last close 119.5, first 100
    const series = makeLinearSeries('2025-01-01', 40, 100, 0.5);
    const m = computeQuantMetrics(series);
    expect(m.latestClose).toBe(119.5);
    // 30d base is index n-31 = 9 -> close 104.5; return = (119.5-104.5)/104.5
    expect(m.return30dPct).toBeCloseTo(14.35, 1);
    // 60d base is series[0] = 100
    expect(m.return60dPct).toBeCloseTo(19.5, 1);
    expect(m.maxDrawdownPct).toBe(0);
  });

  it('computes max drawdown correctly', () => {
    const series = [
      makePricePoint('2025-01-01', 100),
      makePricePoint('2025-01-02', 120),
      makePricePoint('2025-01-03', 90), // -25% from peak
      makePricePoint('2025-01-04', 110),
    ];
    const m = computeQuantMetrics(series);
    expect(m.maxDrawdownPct).toBeCloseTo(25, 1);
    expect(m.latestClose).toBe(110);
  });

  it('handles zero/negative base closes without dividing by zero', () => {
    const series = [
      makePricePoint('2025-01-01', 0),
      makePricePoint('2025-01-02', -5),
      makePricePoint('2025-01-03', 10),
    ];
    const m = computeQuantMetrics(series);
    expect(Number.isFinite(m.return30dPct)).toBe(true);
    expect(Number.isFinite(m.annualizedVolatilityPct)).toBe(true);
    expect(Number.isFinite(m.sharpeProxy)).toBe(true);
  });

  it('computes SMA20 and SMA50 over available window', () => {
    const series = makeLinearSeries('2025-01-01', 25, 100, 1);
    const m = computeQuantMetrics(series);
    // last 20 closes: 105..124 avg = 114.5
    expect(m.sma20).toBeCloseTo(114.5, 1);
    // fewer than 50 points -> sma50 equals sma over all 25 points: avg 100..124 = 112
    expect(m.sma50).toBeCloseTo(112, 1);
  });

  it('computes volume spike ratio vs 30d average', () => {
    const series = makeLinearSeries('2025-01-01', 35, 100, 0.1, (i) =>
      i === 34 ? { volume: 5000 } : {}
    );
    const m = computeQuantMetrics(series);
    // last 30 volumes are all 1000 except last = 5000 -> avg ~1133.33, ratio ~4.41
    expect(m.avgVolume30d).toBeGreaterThan(1000);
    expect(m.volumeSpikeRatio).toBeGreaterThan(4);
  });

  it('computes benchmark-relative alpha when benchmark data exists', () => {
    const series = makeLinearSeries('2025-01-01', 40, 100, 1, (i) => ({
      benchmarkClose: 50 + i * 0.5,
    }));
    const m = computeQuantMetrics(series);
    expect(m.benchmarkReturn30dPct).not.toBe(0);
    expect(m.relativeAlpha30dPct).toBeCloseTo(
      m.return30dPct - m.benchmarkReturn30dPct,
      5
    );
  });

  it('reports zero alpha when benchmark data is absent', () => {
    const series = makeLinearSeries('2025-01-01', 40, 100, 1, () => ({
      benchmarkClose: 0,
    }));
    const m = computeQuantMetrics(series);
    expect(m.benchmarkReturn30dPct).toBe(0);
    expect(m.relativeAlpha30dPct).toBe(0);
  });
});

describe('calculateBrierScore', () => {
  it('is 0 for a perfect forecast', () => {
    expect(calculateBrierScore(100, 1)).toBe(0);
    expect(calculateBrierScore(0, 0)).toBe(0);
  });

  it('is 1 for a maximally wrong forecast', () => {
    expect(calculateBrierScore(100, 0)).toBe(1);
    expect(calculateBrierScore(0, 1)).toBe(1);
  });

  it('clamps out-of-range probabilities', () => {
    expect(calculateBrierScore(150, 1)).toBe(0);
    expect(calculateBrierScore(-20, 0)).toBe(0);
  });

  it('returns squared error for intermediate probabilities', () => {
    // p=0.7, outcome=1 -> (0.7-1)^2 = 0.09
    expect(calculateBrierScore(70, 1)).toBeCloseTo(0.09, 4);
  });
});
