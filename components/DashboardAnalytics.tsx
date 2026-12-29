import React, { useState, useEffect, useMemo } from 'react';
import * as api from '../api.ts';
import type { DashboardAnalyticsData, MonthlyBialStats } from '../types.ts';
import { LoadingSpinner } from './LoadingSpinner.tsx';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS: Record<string, string> = {
  January: 'Jan',
  February: 'Feb',
  March: 'Mar',
  April: 'Apr',
  May: 'May',
  June: 'Jun',
  July: 'Jul',
  August: 'Aug',
  September: 'Sep',
  October: 'Oct',
  November: 'Nov',
  December: 'Dec',
};

interface DashboardAnalyticsProps {
  years: number[];
  currentYear: number;
  assignedBial: string | null;
  isAdmin: boolean;
}

const formatCurrency = (value: number): string =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(value));

const formatPercent = (part: number, whole: number): string => {
  if (!whole || whole <= 0) return '0%';
  return `${((part / whole) * 100).toFixed(1)}%`;
};

export const DashboardAnalytics: React.FC<DashboardAnalyticsProps> = ({
  years,
  currentYear,
  assignedBial,
  isAdmin,
}) => {
  const [analyticsYear, setAnalyticsYear] = useState<number>(currentYear);
  const [selectedScope, setSelectedScope] = useState<string>(
    !isAdmin && assignedBial ? assignedBial : 'ALL'
  );
  const [analytics, setAnalytics] = useState<DashboardAnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await api.fetchDashboardAnalytics(analyticsYear);
        if (!isCancelled) {
          setAnalytics(data);
          setHoveredMonth(null);
          if (selectedScope !== 'ALL' && !data.byBial[selectedScope]) {
            setSelectedScope(!isAdmin && assignedBial && data.byBial[assignedBial] ? assignedBial : 'ALL');
          }
        }
      } catch (e) {
        if (!isCancelled) {
          console.error('Failed to load dashboard analytics:', e);
          setError('Could not load analytics data.');
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };
    load();
    return () => {
      isCancelled = true;
    };
  }, [analyticsYear]);

  const activeSummary = useMemo(() => {
    if (!analytics) return null;
    if (selectedScope === 'ALL') {
      return {
        label: 'Whole Bials (All Upa Bials)',
        isWholeChurch: true,
        pathianRam: analytics.wholeChurch.pathianRam,
        ramthar: analytics.wholeChurch.ramthar,
        tualchhung: analytics.wholeChurch.tualchhung,
        total: analytics.wholeChurch.total,
        contributingFamilies: analytics.wholeChurch.contributingFamilies,
        assignedFamilies: analytics.wholeChurch.totalAssignedFamilies,
        monthly: analytics.wholeChurch.monthly,
      };
    }

    const bialData = analytics.byBial[selectedScope];
    if (!bialData) return null;
    return {
      label: bialData.upaBial,
      isWholeChurch: false,
      pathianRam: bialData.pathianRam,
      ramthar: bialData.ramthar,
      tualchhung: bialData.tualchhung,
      total: bialData.total,
      contributingFamilies: bialData.contributingFamilies,
      assignedFamilies: bialData.assignedFamilies,
      monthly: bialData.monthly,
    };
  }, [analytics, selectedScope]);

  const monthlySeries: MonthlyBialStats[] = useMemo(() => {
    if (!activeSummary) return [];
    return MONTHS.map(month => activeSummary.monthly[month] || {
      month,
      pathianRam: 0,
      ramthar: 0,
      tualchhung: 0,
      total: 0,
      contributingFamilies: 0,
    });
  }, [activeSummary]);

  const maxMonthlyTotal = useMemo(() => {
    const maxVal = monthlySeries.reduce((acc, m) => Math.max(acc, m.total), 0);
    return maxVal > 0 ? maxVal : 1;
  }, [monthlySeries]);

  const activeMonthsCount = useMemo(
    () => monthlySeries.filter(m => m.total > 0).length,
    [monthlySeries]
  );

  const peakMonth = useMemo(() => {
    if (monthlySeries.length === 0) return null;
    return monthlySeries.reduce((best, curr) => (curr.total > best.total ? curr : best), monthlySeries[0]);
  }, [monthlySeries]);

  const bialRows = useMemo(() => {
    if (!analytics) return [];
    return analytics.upaBials.map(name => analytics.byBial[name]).filter(Boolean);
  }, [analytics]);

  const topBial = useMemo(() => {
    if (bialRows.length === 0) return null;
    return bialRows.reduce((best, curr) => (curr.total > best.total ? curr : best), bialRows[0]);
  }, [bialRows]);

  const top3Bials = useMemo(() => {
    return [...bialRows]
      .filter(b => b.total > 0)
      .sort((a, b) => {
        if (b.total !== a.total) return b.total - a.total;
        return a.upaBial.localeCompare(b.upaBial, undefined, { numeric: true, sensitivity: 'base' });
      })
      .slice(0, 3);
  }, [bialRows]);

  const top10Families = useMemo(() => {
    if (!analytics) return [];
    if (selectedScope === 'ALL') {
      return analytics.topFamiliesWholeChurch || [];
    }
    return analytics.byBial[selectedScope]?.topFamilies || [];
  }, [analytics, selectedScope]);

  const maxBialTotal = useMemo(() => {
    const maxVal = bialRows.reduce((acc, b) => Math.max(acc, b.total), 0);
    return maxVal > 0 ? maxVal : 1;
  }, [bialRows]);

  const highlightedMonthStats = useMemo(() => {
    if (!activeSummary) return null;
    if (hoveredMonth && activeSummary.monthly[hoveredMonth]) {
      return activeSummary.monthly[hoveredMonth];
    }
    if (peakMonth && peakMonth.total > 0) return peakMonth;
    return monthlySeries[0] || null;
  }, [activeSummary, hoveredMonth, peakMonth, monthlySeries]);

  // SVG Donut geometry
  const donutSegments = useMemo(() => {
    if (!activeSummary || activeSummary.total <= 0) {
      return { ptrDash: 0, rtDash: 0, tchDash: 0, rtOffset: 0, tchOffset: 0 };
    }
    const circumference = 2 * Math.PI * 52;
    const ptrDash = (activeSummary.pathianRam / activeSummary.total) * circumference;
    const rtDash = (activeSummary.ramthar / activeSummary.total) * circumference;
    const tchDash = (activeSummary.tualchhung / activeSummary.total) * circumference;
    return {
      circumference,
      ptrDash,
      rtDash,
      tchDash,
      rtOffset: -ptrDash,
      tchOffset: -(ptrDash + rtDash),
    };
  }, [activeSummary]);

  return (
    <section className="mt-12 pt-8 border-t border-slate-800/90" aria-label="Tithe Analytics">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            {activeSummary ? activeSummary.label : 'Church Tithe Analytics'}
          </h2>
          <p className="text-sm text-slate-300">
            Contribution overview, monthly trends, and Upa Bial performance for {analyticsYear}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedScope !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedScope('ALL')}
              className="px-3.5 py-2 text-sm font-semibold rounded-lg bg-slate-800 text-amber-300 border border-amber-500/40 hover:bg-slate-700 transition-colors"
            >
              View Whole Bials
            </button>
          )}

          <div className="flex items-center gap-2">
            <label htmlFor="analytics-scope" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Scope
            </label>
            <select
              id="analytics-scope"
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              className="px-3 py-2 text-sm font-semibold text-white bg-[#0a182e] border border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
            >
              <option value="ALL">Whole Bials (All)</option>
              {(analytics?.upaBials || []).map(bial => (
                <option key={bial} value={bial}>
                  {bial}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="analytics-year" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Year
            </label>
            <select
              id="analytics-year"
              value={analyticsYear}
              onChange={(e) => setAnalyticsYear(parseInt(e.target.value, 10))}
              className="px-3 py-2 text-sm font-semibold text-white bg-[#0a182e] border border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
            >
              {years.map(yr => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-[#0a182e] border border-slate-800 rounded-xl p-8">
          <LoadingSpinner message={`Loading ${analyticsYear} analytics...`} />
        </div>
      ) : error ? (
        <div className="bg-red-950/70 border border-red-800 text-red-200 rounded-xl p-6 text-center">
          {error}
        </div>
      ) : analytics && activeSummary ? (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-[#0a182e] border border-slate-800 rounded-xl p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Total Collected ({analyticsYear})
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-amber-400 tabular-nums">
                {formatCurrency(activeSummary.total)}
              </p>
              <p className="mt-2 text-xs text-slate-300 tabular-nums">
                {activeMonthsCount > 0
                  ? `Avg ${formatCurrency(activeSummary.total / activeMonthsCount)} / active month`
                  : 'No contributions recorded yet'}
              </p>
            </div>

            <div className="bg-[#0a182e] border border-slate-800 rounded-xl p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Fund Totals (PTR / RT / TCH)
              </p>
              <div className="mt-2 space-y-1 text-sm tabular-nums">
                <div className="flex justify-between">
                  <span className="text-sky-300">Pathian Ram</span>
                  <span className="font-semibold text-white">{formatCurrency(activeSummary.pathianRam)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-300">Ramthar</span>
                  <span className="font-semibold text-white">{formatCurrency(activeSummary.ramthar)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-amber-300">Tualchhung</span>
                  <span className="font-semibold text-white">{formatCurrency(activeSummary.tualchhung)}</span>
                </div>
              </div>
            </div>

            <div className="bg-[#0a182e] border border-slate-800 rounded-xl p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Contributing Families
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {activeSummary.contributingFamilies}
                {analyticsYear === currentYear && activeSummary.assignedFamilies > 0 && (
                  <span className="text-base font-medium text-slate-400">
                    {' '}/ {activeSummary.assignedFamilies}
                  </span>
                )}
              </p>
              <p className="mt-2 text-xs text-slate-300 tabular-nums">
                {activeSummary.contributingFamilies > 0
                  ? `Avg ${formatCurrency(activeSummary.total / activeSummary.contributingFamilies)} / contributing family`
                  : 'No contributing families yet'}
              </p>
            </div>

            <div className="bg-[#0a182e] border border-slate-800 rounded-xl p-5">
              {activeSummary.isWholeChurch ? (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Top Upa Bial
                  </p>
                  <p className="mt-2 text-xl sm:text-2xl font-bold text-emerald-400 truncate">
                    {topBial && topBial.total > 0 ? topBial.upaBial : '—'}
                  </p>
                  <p className="mt-2 text-xs text-slate-300 tabular-nums">
                    {topBial && topBial.total > 0
                      ? `${formatCurrency(topBial.total)} (${formatPercent(topBial.total, analytics.wholeChurch.total)} of total)`
                      : 'No data yet'}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Share of Whole Bials & Peak
                  </p>
                  <p className="mt-2 text-2xl sm:text-3xl font-bold text-emerald-400 tabular-nums">
                    {formatPercent(activeSummary.total, analytics.wholeChurch.total)}
                  </p>
                  <p className="mt-2 text-xs text-slate-300 tabular-nums">
                    {peakMonth && peakMonth.total > 0
                      ? `Peak: ${peakMonth.month} (${formatCurrency(peakMonth.total)})`
                      : 'No monthly peak yet'}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Monthly Trend + Category Split */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Monthly Stacked Bar Chart */}
            <div className="lg:col-span-2 bg-[#0a182e] border border-slate-800 rounded-xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">Monthly Contribution Trend</h3>
                  <p className="text-xs text-slate-400">Tap or hover a month bar to inspect its breakdown</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-200">
                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block"></span>PTR
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-200">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block"></span>RT
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-200">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block"></span>TCH
                  </span>
                </div>
              </div>

              {/* Active month inspector */}
              {highlightedMonthStats && (
                <div className="mb-4 p-3 rounded-lg bg-[#071222] border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm tabular-nums">
                  <div className="font-bold text-white">
                    {highlightedMonthStats.month} {analyticsYear}
                    <span className="ml-2 font-normal text-slate-400">
                      ({highlightedMonthStats.contributingFamilies} families)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-sky-300">PTR: <strong className="text-white">{formatCurrency(highlightedMonthStats.pathianRam)}</strong></span>
                    <span className="text-emerald-300">RT: <strong className="text-white">{formatCurrency(highlightedMonthStats.ramthar)}</strong></span>
                    <span className="text-amber-300">TCH: <strong className="text-white">{formatCurrency(highlightedMonthStats.tualchhung)}</strong></span>
                    <span className="text-amber-400 font-bold">Total: {formatCurrency(highlightedMonthStats.total)}</span>
                  </div>
                </div>
              )}

              <div className="h-56 flex items-end gap-1.5 sm:gap-2.5 pt-4 pb-1 px-1 border-b border-slate-800">
                {monthlySeries.map(m => {
                  const totalPct = Math.round((m.total / maxMonthlyTotal) * 100);
                  const ptrShare = m.total > 0 ? (m.pathianRam / m.total) * 100 : 0;
                  const rtShare = m.total > 0 ? (m.ramthar / m.total) * 100 : 0;
                  const tchShare = m.total > 0 ? (m.tualchhung / m.total) * 100 : 0;
                  const isHighlighted = highlightedMonthStats?.month === m.month;

                  return (
                    <button
                      key={m.month}
                      type="button"
                      onMouseEnter={() => setHoveredMonth(m.month)}
                      onFocus={() => setHoveredMonth(m.month)}
                      onClick={() => setHoveredMonth(m.month)}
                      className="flex-1 h-full flex flex-col items-center justify-end group focus:outline-none"
                      aria-label={`${m.month}: ${formatCurrency(m.total)}`}
                    >
                      <div className="w-full flex-1 flex items-end justify-center">
                        <div
                          className={`w-full max-w-[30px] rounded-t-md overflow-hidden flex flex-col-reverse transition-all duration-200 ${
                            isHighlighted ? 'ring-2 ring-amber-400/80' : 'opacity-90 group-hover:opacity-100'
                          }`}
                          style={{ height: m.total > 0 ? `${Math.max(totalPct, 4)}%` : '3px' }}
                        >
                          {m.total > 0 ? (
                            <>
                              <div className="w-full bg-sky-400" style={{ height: `${ptrShare}%` }} />
                              <div className="w-full bg-emerald-400" style={{ height: `${rtShare}%` }} />
                              <div className="w-full bg-amber-400" style={{ height: `${tchShare}%` }} />
                            </>
                          ) : (
                            <div className="w-full h-full bg-slate-800" />
                          )}
                        </div>
                      </div>
                      <span className={`mt-2 text-[10px] sm:text-xs font-medium ${isHighlighted ? 'text-amber-300' : 'text-slate-400'}`}>
                        {SHORT_MONTHS[m.month]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Share Donut & Breakdown */}
            <div className="bg-[#0a182e] border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Category Share</h3>
                <p className="text-xs text-slate-400">Distribution across tithe categories</p>
              </div>

              <div className="my-5 flex items-center justify-center">
                <div className="relative w-36 h-36">
                  <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
                    <circle
                      cx="64"
                      cy="64"
                      r="52"
                      fill="transparent"
                      stroke="#1e293b"
                      strokeWidth="16"
                    />
                    {activeSummary.total > 0 && donutSegments.circumference && (
                      <>
                        <circle
                          cx="64"
                          cy="64"
                          r="52"
                          fill="transparent"
                          stroke="#38bdf8"
                          strokeWidth="16"
                          strokeDasharray={`${donutSegments.ptrDash} ${donutSegments.circumference}`}
                          strokeDashoffset={0}
                        />
                        <circle
                          cx="64"
                          cy="64"
                          r="52"
                          fill="transparent"
                          stroke="#34d399"
                          strokeWidth="16"
                          strokeDasharray={`${donutSegments.rtDash} ${donutSegments.circumference}`}
                          strokeDashoffset={donutSegments.rtOffset}
                        />
                        <circle
                          cx="64"
                          cy="64"
                          r="52"
                          fill="transparent"
                          stroke="#fbbf24"
                          strokeWidth="16"
                          strokeDasharray={`${donutSegments.tchDash} ${donutSegments.circumference}`}
                          strokeDashoffset={donutSegments.tchOffset}
                        />
                      </>
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                    <span className="text-[11px] uppercase tracking-wider text-slate-400">Total</span>
                    <span className="text-sm font-bold text-white tabular-nums">
                      {formatCurrency(activeSummary.total)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-sm tabular-nums">
                {[
                  { label: 'Pathian Ram', value: activeSummary.pathianRam, barColor: 'bg-sky-400', textColor: 'text-sky-300' },
                  { label: 'Ramthar', value: activeSummary.ramthar, barColor: 'bg-emerald-400', textColor: 'text-emerald-300' },
                  { label: 'Tualchhung', value: activeSummary.tualchhung, barColor: 'bg-amber-400', textColor: 'text-amber-300' },
                ].map(cat => {
                  const pct = activeSummary.total > 0 ? (cat.value / activeSummary.total) * 100 : 0;
                  return (
                    <div key={cat.label}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className={`font-semibold ${cat.textColor}`}>{cat.label}</span>
                        <span className="text-slate-200">
                          {formatCurrency(cat.value)} ({pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full ${cat.barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Top 3 Highest Contributing Upa Bials */}
          <div className="bg-[#0a182e] border border-slate-800 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-lg font-bold text-white">Top 3 Highest Contributing Upa Bials ({analyticsYear})</h3>
                <p className="text-xs text-slate-400">Highest total contributions across all Upa Bials &bull; Select a card to view its analytics</p>
              </div>
            </div>

            {top3Bials.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">No Upa Bial contributions recorded for {analyticsYear}.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {top3Bials.map((bial, index) => {
                  const isSelected = selectedScope === bial.upaBial;
                  const rankAccent =
                    index === 0
                      ? 'text-amber-400'
                      : index === 1
                      ? 'text-slate-200'
                      : 'text-orange-300';
                  return (
                    <button
                      key={bial.upaBial}
                      type="button"
                      onClick={() => setSelectedScope(bial.upaBial)}
                      className={`text-left rounded-xl p-4 border transition-colors ${
                        isSelected
                          ? 'bg-[#102442] border-amber-400/70'
                          : 'bg-[#081222] border-slate-800 hover:bg-[#0e1f3a] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className={`text-xl font-extrabold tabular-nums ${rankAccent}`}>
                          #{index + 1}
                        </span>
                        <span className="text-xs font-medium text-slate-400 tabular-nums">
                          {formatPercent(bial.total, analytics.wholeChurch.total)} of total
                        </span>
                      </div>
                      <p className="mt-2 text-base font-bold text-white truncate" title={bial.upaBial}>
                        {bial.upaBial}
                      </p>
                      <p className="mt-1 text-2xl font-bold text-amber-400 tabular-nums">
                        {formatCurrency(bial.total)}
                      </p>
                      <p className="mt-1 text-xs text-slate-400 tabular-nums">
                        {bial.contributingFamilies} contributing {bial.contributingFamilies === 1 ? 'family' : 'families'}
                      </p>
                      <div className="mt-3 pt-2.5 border-t border-slate-800/90 grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <span className="block text-sky-300">PTR</span>
                          <span className="font-semibold text-slate-200">{formatCurrency(bial.pathianRam)}</span>
                        </div>
                        <div>
                          <span className="block text-emerald-300">RT</span>
                          <span className="font-semibold text-slate-200">{formatCurrency(bial.ramthar)}</span>
                        </div>
                        <div>
                          <span className="block text-amber-300">TCH</span>
                          <span className="font-semibold text-slate-200">{formatCurrency(bial.tualchhung)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Top 10 Highest Contributing Individual Families */}
          <div className="bg-[#0a182e] border border-slate-800 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Top 10 Highest Contributing Families ({analyticsYear})
                </h3>
                <p className="text-xs text-slate-400">
                  {activeSummary.isWholeChurch
                    ? `Highest individual family contributions across all Upa Bials in ${analyticsYear}`
                    : `Highest individual family contributions within ${activeSummary.label} in ${analyticsYear}`}
                </p>
              </div>
            </div>

            {top10Families.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 px-5 text-center">
                No individual family contributions recorded for {activeSummary.isWholeChurch ? analyticsYear : `${activeSummary.label} in ${analyticsYear}`}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full divide-y divide-slate-800">
                  <thead className="bg-[#0f223d]">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider w-16">Rank</th>
                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">Chhungkua</th>
                      {activeSummary.isWholeChurch && (
                        <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">Upa Bial</th>
                      )}
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-sky-300 uppercase tracking-wider">PTR</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-emerald-300 uppercase tracking-wider">RT</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-amber-300 uppercase tracking-wider">TCH</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-white uppercase tracking-wider">Total</th>
                    </tr>
                  </thead>
                  <tbody className="bg-[#081222] divide-y divide-slate-800 tabular-nums text-sm">
                    {top10Families.map((fam, idx) => {
                      const rankColor =
                        idx === 0
                          ? 'text-amber-400 font-extrabold'
                          : idx === 1
                          ? 'text-slate-100 font-bold'
                          : idx === 2
                          ? 'text-orange-300 font-bold'
                          : 'text-slate-400 font-semibold';
                      return (
                        <tr key={fam.familyId} className="hover:bg-[#102442] transition-colors">
                          <td className={`px-4 py-3 whitespace-nowrap ${rankColor}`}>
                            #{idx + 1}
                          </td>
                          <td className="px-4 py-3 max-w-[170px] sm:max-w-[280px] truncate font-semibold text-white" title={fam.name}>
                            {fam.name}
                          </td>
                          {activeSummary.isWholeChurch && (
                            <td className="px-4 py-3 whitespace-nowrap text-slate-300">
                              <button
                                type="button"
                                onClick={() => analytics.byBial[fam.upaBial] && setSelectedScope(fam.upaBial)}
                                className={analytics.byBial[fam.upaBial] ? 'hover:text-amber-300 transition-colors text-left' : 'text-left cursor-default'}
                              >
                                {fam.upaBial}
                              </button>
                            </td>
                          )}
                          <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(fam.pathianRam)}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(fam.ramthar)}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(fam.tualchhung)}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-bold text-amber-400">{formatCurrency(fam.total)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Per-Bial Comparison Table (Whole Bials mode) OR Monthly Table (Single Bial mode) */}
          {activeSummary.isWholeChurch ? (
            <div className="bg-[#0a182e] border border-slate-800 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-white">Each Upa Bial Breakdown ({analyticsYear})</h3>
                  <p className="text-xs text-slate-400">Click any Upa Bial row to view detailed analytics for that Bial</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full divide-y divide-slate-800">
                  <thead className="bg-[#0f223d]">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">Upa Bial</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-slate-200 uppercase tracking-wider">Families</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-sky-300 uppercase tracking-wider">PTR</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-emerald-300 uppercase tracking-wider">RT</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-amber-300 uppercase tracking-wider">TCH</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-white uppercase tracking-wider">Total</th>
                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider min-w-[140px]">Share</th>
                    </tr>
                  </thead>
                  <tbody className="bg-[#081222] divide-y divide-slate-800 tabular-nums text-sm">
                    {bialRows.map(bial => {
                      const sharePct = analytics.wholeChurch.total > 0
                        ? (bial.total / analytics.wholeChurch.total) * 100
                        : 0;
                      const barPct = (bial.total / maxBialTotal) * 100;
                      return (
                        <tr
                          key={bial.upaBial}
                          onClick={() => setSelectedScope(bial.upaBial)}
                          className="hover:bg-[#102442] cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3 whitespace-nowrap font-semibold text-white hover:text-amber-300">
                            {bial.upaBial}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right text-slate-300">
                            {bial.contributingFamilies}
                            {analyticsYear === currentYear && bial.assignedFamilies > 0 ? ` / ${bial.assignedFamilies}` : ''}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(bial.pathianRam)}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(bial.ramthar)}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(bial.tualchhung)}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-bold text-amber-400">{formatCurrency(bial.total)}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                                <div className="h-full bg-amber-400" style={{ width: `${barPct}%` }} />
                              </div>
                              <span className="text-xs text-slate-300 w-11 text-right">{sharePct.toFixed(1)}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-[#12294a] tabular-nums text-sm font-bold text-white">
                    <tr>
                      <td className="px-4 py-3.5 uppercase">Whole Bials Total</td>
                      <td className="px-4 py-3.5 text-right">
                        {analytics.wholeChurch.contributingFamilies}
                        {analyticsYear === currentYear && analytics.wholeChurch.totalAssignedFamilies > 0
                          ? ` / ${analytics.wholeChurch.totalAssignedFamilies}`
                          : ''}
                      </td>
                      <td className="px-4 py-3.5 text-right">{formatCurrency(analytics.wholeChurch.pathianRam)}</td>
                      <td className="px-4 py-3.5 text-right">{formatCurrency(analytics.wholeChurch.ramthar)}</td>
                      <td className="px-4 py-3.5 text-right">{formatCurrency(analytics.wholeChurch.tualchhung)}</td>
                      <td className="px-4 py-3.5 text-right text-amber-400">{formatCurrency(analytics.wholeChurch.total)}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-300">100%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-[#0a182e] border border-slate-800 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-white">{activeSummary.label} &ndash; Monthly Breakdown ({analyticsYear})</h3>
                  <p className="text-xs text-slate-400">Month-by-month totals and active contributing families</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full divide-y divide-slate-800">
                  <thead className="bg-[#0f223d]">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">Month</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-slate-200 uppercase tracking-wider">Families</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-sky-300 uppercase tracking-wider">PTR</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-emerald-300 uppercase tracking-wider">RT</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-amber-300 uppercase tracking-wider">TCH</th>
                      <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-white uppercase tracking-wider">Total</th>
                    </tr>
                  </thead>
                  <tbody className="bg-[#081222] divide-y divide-slate-800 tabular-nums text-sm">
                    {monthlySeries.map(m => (
                      <tr key={m.month} className="hover:bg-[#102442] transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap font-semibold text-white">{m.month}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-right text-slate-300">{m.contributingFamilies}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(m.pathianRam)}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(m.ramthar)}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-right text-slate-200">{formatCurrency(m.tualchhung)}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-right font-bold text-amber-400">{formatCurrency(m.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#12294a] tabular-nums text-sm font-bold text-white">
                    <tr>
                      <td className="px-4 py-3.5 uppercase">Annual Total</td>
                      <td className="px-4 py-3.5 text-right">{activeSummary.contributingFamilies}</td>
                      <td className="px-4 py-3.5 text-right">{formatCurrency(activeSummary.pathianRam)}</td>
                      <td className="px-4 py-3.5 text-right">{formatCurrency(activeSummary.ramthar)}</td>
                      <td className="px-4 py-3.5 text-right">{formatCurrency(activeSummary.tualchhung)}</td>
                      <td className="px-4 py-3.5 text-right text-amber-400">{formatCurrency(activeSummary.total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
};
