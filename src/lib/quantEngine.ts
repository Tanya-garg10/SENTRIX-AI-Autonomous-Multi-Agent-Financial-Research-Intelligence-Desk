import type { PricePoint, QuantMetrics } from '../types/sentrix.ts';

export function computeQuantMetrics(priceSeries: PricePoint[]): QuantMetrics {
  if (priceSeries.length === 0) {
    return {
      latestClose: 0,
      return30dPct: 0,
      return60dPct: 0,
      benchmarkReturn30dPct: 0,
      relativeAlpha30dPct: 0,
      annualizedVolatilityPct: 0,
      maxDrawdownPct: 0,
      sharpeProxy: 0,
      avgVolume30d: 0,
      volumeSpikeRatio: 1,
      sma20: 0,
      sma50: 0,
    };
  }

  const n = priceSeries.length;
  const latest = priceSeries[n - 1];
  const latestClose = latest.close;

  const idx30 = Math.max(0, n - 31);
  const base30 = priceSeries[idx30];
  const return30dPct =
    base30.close > 0 ? ((latestClose - base30.close) / base30.close) * 100 : 0;

  const base60 = priceSeries[0];
  const return60dPct =
    base60.close > 0 ? ((latestClose - base60.close) / base60.close) * 100 : 0;

  const hasBenchmark = base30.benchmarkClose > 0 && latest.benchmarkClose > 0;
  const benchmarkReturn30dPct = hasBenchmark
    ? ((latest.benchmarkClose - base30.benchmarkClose) / base30.benchmarkClose) * 100
    : 0;

  const relativeAlpha30dPct = hasBenchmark ? return30dPct - benchmarkReturn30dPct : 0;

  const dailyReturns: number[] = [];
  for (let i = 1; i < n; i++) {
    const prev = priceSeries[i - 1].close;
    const curr = priceSeries[i].close;
    if (prev > 0) {
      dailyReturns.push((curr - prev) / prev);
    }
  }

  const meanReturn =
    dailyReturns.length > 0
      ? dailyReturns.reduce((acc, v) => acc + v, 0) / dailyReturns.length
      : 0;

  const variance =
    dailyReturns.length > 1
      ? dailyReturns.reduce((acc, v) => acc + (v - meanReturn) ** 2, 0) /
        (dailyReturns.length - 1)
      : 0;

  const dailyVol = Math.sqrt(variance);
  const annualizedVolatilityPct = dailyVol * Math.sqrt(252) * 100;

  let peak = priceSeries[0].close;
  let maxDd = 0;
  for (const pt of priceSeries) {
    if (pt.close > peak) peak = pt.close;
    if (peak > 0) {
      const dd = ((peak - pt.close) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
    }
  }

  const annualizedReturnPct = meanReturn * 252 * 100;
  const sharpeProxy =
    annualizedVolatilityPct > 0.01
      ? (annualizedReturnPct - 4.5) / annualizedVolatilityPct
      : 0;

  const last30 = priceSeries.slice(Math.max(0, n - 30));
  const avgVolume30d =
    last30.length > 0
      ? last30.reduce((acc, pt) => acc + pt.volume, 0) / last30.length
      : 0;
  const volumeSpikeRatio = avgVolume30d > 0 ? latest.volume / avgVolume30d : 1;

  const last20 = priceSeries.slice(Math.max(0, n - 20));
  const sma20 =
    last20.length > 0
      ? last20.reduce((acc, pt) => acc + pt.close, 0) / last20.length
      : latestClose;

  const last50 = priceSeries.slice(Math.max(0, n - 50));
  const sma50 =
    last50.length > 0
      ? last50.reduce((acc, pt) => acc + pt.close, 0) / last50.length
      : latestClose;

  return {
    latestClose: Number(latestClose.toFixed(2)),
    return30dPct: Number(return30dPct.toFixed(2)),
    return60dPct: Number(return60dPct.toFixed(2)),
    benchmarkReturn30dPct: Number(benchmarkReturn30dPct.toFixed(2)),
    relativeAlpha30dPct: Number(relativeAlpha30dPct.toFixed(2)),
    annualizedVolatilityPct: Number(annualizedVolatilityPct.toFixed(2)),
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    sharpeProxy: Number(sharpeProxy.toFixed(2)),
    avgVolume30d: Math.round(avgVolume30d),
    volumeSpikeRatio: Number(volumeSpikeRatio.toFixed(2)),
    sma20: Number(sma20.toFixed(2)),
    sma50: Number(sma50.toFixed(2)),
  };
}

export function calculateBrierScore(probabilityPct: number, outcome: 0 | 1): number {
  const p = Math.min(1, Math.max(0, probabilityPct / 100));
  return Number(((p - outcome) ** 2).toFixed(4));
}
