import React, { useState, useEffect, useMemo } from 'react';
import * as api from '../api.ts';
import type { FamilyYearlyTitheData } from '../types.ts';
import { LoadingSpinner } from './LoadingSpinner.tsx';
import {
  REPORT_MONTHS,
  calculateFamilyYearlyTotals,
  exportFamilyYearlyExcel,
  exportFamilyYearlyPdf,
  exportFamilyYearlyCsv,
  type ExportFamilyInfo,
} from '../utils/familyExport.ts';

interface FamilyYearlyReportProps {
  familyId: string;
  year: number;
  availableYears?: number[];
  onBack: () => void;
  onGoToDashboard: () => void;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', { style: 'decimal' }).format(value);
};

const PdfIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm-6.5-2H9v1.5h.5c.28 0 .5-.22.5-.5v-.5zm5 0h-1.5v1.5H15v-1c0-.28-.22-.5-.5-.5zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6z" />
  </svg>
);

const PrintIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zM16 19H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zM18 3H6v4h12V3z" />
  </svg>
);

const ExportIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19 12v7H5v-7H3v7c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zM13 12.67l2.59-2.58L17 11.5l-5 5-5-5 1.41-1.41L11 12.67V3h2v9.67z" />
  </svg>
);

const CsvIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11zm-9.5-7H11v1.5H9v2h2V18H8.5c-.83 0-1.5-.67-1.5-1.5v-2c0-.83.67-1.5 1.5-1.5zm4 0H15v1.5h-2v.5h1.5c.55 0 1 .45 1 1V17c0 .55-.45 1-1 1h-2.5v-1.5H14v-.5h-1.5c-.55 0-1-.45-1-1v-1c0-.55.45-1 1-1z" />
  </svg>
);

export const FamilyYearlyReport: React.FC<FamilyYearlyReportProps> = ({
  familyId,
  year,
  availableYears,
  onBack,
  onGoToDashboard,
}) => {
  const [selectedReportYear, setSelectedReportYear] = useState<number>(year);
  const [reportData, setReportData] = useState<FamilyYearlyTitheData | null>(null);
  const [familyInfo, setFamilyInfo] = useState<ExportFamilyInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedReportYear(year);
  }, [year, familyId]);

  const yearOptions = useMemo(() => {
    if (availableYears && availableYears.length > 0) {
      return availableYears.includes(selectedReportYear)
        ? availableYears
        : [...availableYears, selectedReportYear].sort((a, b) => a - b);
    }
    const baseYear = new Date().getFullYear();
    const fallback = Array.from({ length: 11 }, (_, i) => baseYear - 5 + i);
    return fallback.includes(selectedReportYear)
      ? fallback
      : [...fallback, selectedReportYear].sort((a, b) => a - b);
  }, [availableYears, selectedReportYear]);

  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const { data, familyInfo: info } = await api.fetchFamilyYearlyData(selectedReportYear, familyId);
        if (isMounted) {
          setReportData(data);
          setFamilyInfo(info);
        }
      } catch (e: unknown) {
        if (isMounted) {
          const message = e instanceof Error ? e.message : 'Could not fetch family report data.';
          setError(message);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };
    fetchData();
    return () => {
      isMounted = false;
    };
  }, [selectedReportYear, familyId]);

  const totals = useMemo(() => {
    if (!reportData) {
      return { pathianRam: 0, ramthar: 0, tualchhung: 0, grandTotal: 0, contributingMonths: 0 };
    }
    return calculateFamilyYearlyTotals(reportData);
  }, [reportData]);

  const bialDisplay = useMemo(() => {
    if (!familyInfo) return 'Unassigned';
    if (familyInfo.yearBials && familyInfo.yearBials.length > 0) {
      return familyInfo.yearBials.join(', ');
    }
    return familyInfo.currentBial || 'Unassigned';
  }, [familyInfo]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = () => {
    if (!reportData || !familyInfo) return;
    exportFamilyYearlyExcel(familyInfo, selectedReportYear, reportData);
  };

  const handleExportPdf = () => {
    if (!reportData || !familyInfo) return;
    exportFamilyYearlyPdf(familyInfo, selectedReportYear, reportData);
  };

  const handleExportCsv = () => {
    if (!reportData || !familyInfo) return;
    exportFamilyYearlyCsv(familyInfo, selectedReportYear, reportData);
  };

  if (isLoading) return <LoadingSpinner message={`Loading ${selectedReportYear} contribution report...`} />;
  if (error) {
    return (
      <div className="space-y-4">
        <div className="text-center p-8 bg-red-950/80 text-red-200 rounded-lg border border-red-800">{error}</div>
        <div className="flex justify-center gap-3">
          <button
            onClick={onBack}
            className="bg-slate-800 text-white border border-slate-700 font-semibold px-4 py-2 rounded-lg hover:bg-slate-700 transition-colors text-sm"
          >
            &larr; Back
          </button>
        </div>
      </div>
    );
  }
  if (!reportData || !familyInfo) {
    return <div className="text-center p-8 text-slate-300">No data available for this family for the selected year.</div>;
  }

  return (
    <div className="printable-area">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">{familyInfo.name}</h2>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-300 mt-1">
            <span>S/N {familyInfo.ipSerialNo ?? 'N/A'}</span>
            <span aria-hidden="true">&middot;</span>
            <span>{bialDisplay}</span>
            <span aria-hidden="true">&middot;</span>
            <span>Yearly Contributions ({selectedReportYear})</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 no-print items-center">
          <div className="flex items-center gap-2 mr-1">
            <label htmlFor="family-report-year" className="text-sm font-medium text-slate-200 whitespace-nowrap">
              Year
            </label>
            <select
              id="family-report-year"
              value={selectedReportYear}
              onChange={(e) => setSelectedReportYear(parseInt(e.target.value, 10))}
              className="px-3 py-2 text-sm font-semibold text-white bg-[#0e1f38] border border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 bg-emerald-600 text-white px-3.5 py-2 rounded-lg hover:bg-emerald-700 text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
            title="Export Yearly Contributions to Excel"
          >
            <ExportIcon className="w-4 h-4" />
            <span>Excel</span>
          </button>
          <button
            onClick={handleExportPdf}
            className="flex items-center gap-2 bg-rose-600 text-white px-3.5 py-2 rounded-lg hover:bg-rose-700 text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
            title="Export Yearly Contributions to PDF"
          >
            <PdfIcon className="w-4 h-4" />
            <span>PDF</span>
          </button>
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-2 bg-teal-600 text-white px-3.5 py-2 rounded-lg hover:bg-teal-700 text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
            title="Export Yearly Contributions to CSV"
          >
            <CsvIcon className="w-4 h-4" />
            <span>CSV</span>
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 bg-blue-600 text-white px-3.5 py-2 rounded-lg hover:bg-blue-700 text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
            title="Print Yearly Report"
          >
            <PrintIcon className="w-4 h-4" />
            <span>Print</span>
          </button>

          <div className="h-6 w-px bg-slate-700 mx-1 hidden sm:block"></div>

          <button
            onClick={onBack}
            className="bg-slate-800 text-white border border-slate-700 font-semibold px-3.5 py-2 rounded-lg hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#040b18] focus:ring-slate-500 transition-colors text-sm whitespace-nowrap shrink-0"
          >
            &larr; Back
          </button>
          <button
            onClick={onGoToDashboard}
            className="flex items-center gap-2 bg-slate-800 text-white border border-slate-700 font-semibold px-3.5 py-2 rounded-lg hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#040b18] focus:ring-slate-500 transition-colors text-sm whitespace-nowrap shrink-0"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
            </svg>
            <span>Dashboard</span>
          </button>
        </div>
      </div>

      {/* Yearly Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-lg bg-[#0a182e] divide-y lg:divide-y-0 lg:divide-x divide-slate-800 mb-6 overflow-hidden">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-300">Pathian Ram ({selectedReportYear})</div>
          <div className="text-xl font-bold text-white tabular-nums mt-1">{formatCurrency(totals.pathianRam)}</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-300">Ramthar ({selectedReportYear})</div>
          <div className="text-xl font-bold text-white tabular-nums mt-1">{formatCurrency(totals.ramthar)}</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-300">Tualchhung ({selectedReportYear})</div>
          <div className="text-xl font-bold text-white tabular-nums mt-1">{formatCurrency(totals.tualchhung)}</div>
        </div>
        <div className="p-4 bg-[#0f223d]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-200">
            <span>Yearly Total</span>
            <span className="tabular-nums">{totals.contributingMonths} / 12 months</span>
          </div>
          <div className="text-xl font-extrabold text-amber-400 tabular-nums mt-1">{formatCurrency(totals.grandTotal)}</div>
        </div>
      </div>

      {totals.grandTotal === 0 && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-amber-950/70 border border-amber-700/60 text-sm text-amber-200 no-print">
          No contributions were recorded for {familyInfo.name} in {selectedReportYear}. You can switch the year above or still export the yearly statement.
        </div>
      )}

      <div className="overflow-x-auto border border-slate-800 rounded-lg">
        <table className="min-w-full divide-y divide-slate-800">
          <thead className="bg-[#0f223d]">
            <tr>
              <th scope="col" className="px-3 py-3 sm:px-4 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">Month</th>
              <th scope="col" className="px-3 py-3 sm:px-4 text-right text-xs font-bold text-slate-200 uppercase tracking-wider">Pathian Ram</th>
              <th scope="col" className="px-3 py-3 sm:px-4 text-right text-xs font-bold text-slate-200 uppercase tracking-wider">Ramthar</th>
              <th scope="col" className="px-3 py-3 sm:px-4 text-right text-xs font-bold text-slate-200 uppercase tracking-wider">Tualchhung</th>
              <th scope="col" className="px-3 py-3 sm:px-4 text-right text-xs font-bold text-white uppercase tracking-wider">Monthly Total</th>
            </tr>
          </thead>
          <tbody className="bg-[#081222] divide-y divide-slate-800">
            {REPORT_MONTHS.map((month) => {
              const tithe = reportData[month] || { pathianRam: 0, ramthar: 0, tualchhung: 0 };
              const monthlyTotal = tithe.pathianRam + tithe.ramthar + tithe.tualchhung;
              return (
                <tr key={month} className="hover:bg-[#102442]">
                  <td className="px-3 py-3 sm:px-4 whitespace-nowrap text-sm font-semibold text-white">{month}</td>
                  <td className="px-3 py-3 sm:px-4 whitespace-nowrap text-sm text-slate-200 text-right tabular-nums">{formatCurrency(tithe.pathianRam)}</td>
                  <td className="px-3 py-3 sm:px-4 whitespace-nowrap text-sm text-slate-200 text-right tabular-nums">{formatCurrency(tithe.ramthar)}</td>
                  <td className="px-3 py-3 sm:px-4 whitespace-nowrap text-sm text-slate-200 text-right tabular-nums">{formatCurrency(tithe.tualchhung)}</td>
                  <td className="px-3 py-3 sm:px-4 whitespace-nowrap text-sm font-bold text-white text-right tabular-nums">{formatCurrency(monthlyTotal)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-[#12294a]">
            <tr>
              <td className="px-3 py-4 sm:px-4 text-left text-sm font-extrabold text-white uppercase">Grand Total</td>
              <td className="px-3 py-4 sm:px-4 whitespace-nowrap text-sm font-bold text-white text-right tabular-nums">{formatCurrency(totals.pathianRam)}</td>
              <td className="px-3 py-4 sm:px-4 whitespace-nowrap text-sm font-bold text-white text-right tabular-nums">{formatCurrency(totals.ramthar)}</td>
              <td className="px-3 py-4 sm:px-4 whitespace-nowrap text-sm font-bold text-white text-right tabular-nums">{formatCurrency(totals.tualchhung)}</td>
              <td className="px-3 py-4 sm:px-4 whitespace-nowrap text-sm font-black text-amber-400 text-right tabular-nums">{formatCurrency(totals.grandTotal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
