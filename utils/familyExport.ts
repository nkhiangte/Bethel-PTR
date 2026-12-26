import { utils, writeFile } from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { FamilyYearlyTitheData, Tithe } from '../types.ts';

export const REPORT_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export interface ExportFamilyInfo {
  name: string;
  ipSerialNo: number | null;
  currentBial?: string | null;
  yearBials?: string[];
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', { style: 'decimal' }).format(value);
};

const getSanitizedFileNamePart = (name: string) => {
  return name.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Family';
};

const getBialLabel = (familyInfo: ExportFamilyInfo) => {
  if (familyInfo.yearBials && familyInfo.yearBials.length > 0) {
    return familyInfo.yearBials.join(', ');
  }
  return familyInfo.currentBial || 'Unassigned';
};

export const calculateFamilyYearlyTotals = (reportData: FamilyYearlyTitheData) => {
  const totals = {
    pathianRam: 0,
    ramthar: 0,
    tualchhung: 0,
    grandTotal: 0,
    contributingMonths: 0,
  };

  REPORT_MONTHS.forEach((month) => {
    const tithe: Tithe = reportData[month] || { pathianRam: 0, ramthar: 0, tualchhung: 0 };
    const pr = Number(tithe.pathianRam || 0);
    const rt = Number(tithe.ramthar || 0);
    const tch = Number(tithe.tualchhung || 0);
    const monthTotal = pr + rt + tch;

    totals.pathianRam += pr;
    totals.ramthar += rt;
    totals.tualchhung += tch;
    totals.grandTotal += monthTotal;
    if (monthTotal > 0) {
      totals.contributingMonths += 1;
    }
  });

  return totals;
};

export const exportFamilyYearlyExcel = (
  familyInfo: ExportFamilyInfo,
  year: number,
  reportData: FamilyYearlyTitheData
) => {
  const totals = calculateFamilyYearlyTotals(reportData);
  const bialLabel = getBialLabel(familyInfo);

  const headerData = [
    [`Yearly Tithe Report - ${familyInfo.name}`],
    [`Year: ${year}`, `S/N: ${familyInfo.ipSerialNo ?? 'N/A'}`, `Upa Bial: ${bialLabel}`],
    [],
  ];

  const worksheet = utils.aoa_to_sheet(headerData);

  const tableBody = REPORT_MONTHS.map((month) => {
    const tithe = reportData[month] || { pathianRam: 0, ramthar: 0, tualchhung: 0 };
    const pr = Number(tithe.pathianRam || 0);
    const rt = Number(tithe.ramthar || 0);
    const tch = Number(tithe.tualchhung || 0);
    return {
      'Month': month,
      'Pathian Ram': pr,
      'Ramthar': rt,
      'Tualchhung': tch,
      'Monthly Total': pr + rt + tch,
    };
  });

  const footer = {
    'Month': 'Grand Total',
    'Pathian Ram': totals.pathianRam,
    'Ramthar': totals.ramthar,
    'Tualchhung': totals.tualchhung,
    'Monthly Total': totals.grandTotal,
  };

  utils.sheet_add_json(worksheet, tableBody, { origin: -1, skipHeader: false });
  utils.sheet_add_json(worksheet, [footer], { origin: -1, skipHeader: true });

  worksheet['!cols'] = [
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
  ];

  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, worksheet, 'Family Report');
  writeFile(workbook, `Tithe_Report_${getSanitizedFileNamePart(familyInfo.name)}_${year}.xlsx`);
};

export const exportFamilyYearlyPdf = (
  familyInfo: ExportFamilyInfo,
  year: number,
  reportData: FamilyYearlyTitheData
) => {
  const totals = calculateFamilyYearlyTotals(reportData);
  const bialLabel = getBialLabel(familyInfo);
  const doc = new jsPDF();

  autoTable(doc, {
    body: [
      [`Yearly Contribution Report: ${familyInfo.name}`],
      [`Year: ${year}  |  S/N: ${familyInfo.ipSerialNo ?? 'N/A'}  |  Upa Bial: ${bialLabel}`],
    ],
    theme: 'plain',
    styles: { fontSize: 13, halign: 'center' },
    didParseCell: (hookData) => {
      if (hookData.row.index === 1) {
        hookData.cell.styles.fontSize = 10;
        hookData.cell.styles.textColor = [71, 85, 105];
      }
    },
  });

  const head = [['Month', 'Pathian Ram', 'Ramthar', 'Tualchhung', 'Monthly Total']];
  const body = REPORT_MONTHS.map((month) => {
    const tithe = reportData[month] || { pathianRam: 0, ramthar: 0, tualchhung: 0 };
    const pr = Number(tithe.pathianRam || 0);
    const rt = Number(tithe.ramthar || 0);
    const tch = Number(tithe.tualchhung || 0);
    return [
      month,
      formatCurrency(pr),
      formatCurrency(rt),
      formatCurrency(tch),
      formatCurrency(pr + rt + tch),
    ];
  });

  const foot = [[
    'Grand Total',
    formatCurrency(totals.pathianRam),
    formatCurrency(totals.ramthar),
    formatCurrency(totals.tualchhung),
    formatCurrency(totals.grandTotal),
  ]];

  autoTable(doc, {
    head,
    body,
    foot,
    startY: ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 24) + 2,
    headStyles: { fillColor: [241, 245, 249], textColor: [48, 63, 84], fontStyle: 'bold' },
    footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
    styles: { halign: 'right', lineColor: [203, 213, 225], lineWidth: 0.1 },
    columnStyles: {
      0: { halign: 'left' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`PathianRam_Report_${getSanitizedFileNamePart(familyInfo.name)}_${year}.pdf`);
};

export const exportFamilyYearlyCsv = (
  familyInfo: ExportFamilyInfo,
  year: number,
  reportData: FamilyYearlyTitheData
) => {
  const totals = calculateFamilyYearlyTotals(reportData);
  const bialLabel = getBialLabel(familyInfo);

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [
    [`Family`, familyInfo.name, `Year`, year, `S/N`, familyInfo.ipSerialNo ?? 'N/A', `Upa Bial`, bialLabel].map(escapeCsv).join(','),
    ['Month', 'Pathian Ram', 'Ramthar', 'Tualchhung', 'Monthly Total'].map(escapeCsv).join(','),
  ];

  REPORT_MONTHS.forEach((month) => {
    const tithe = reportData[month] || { pathianRam: 0, ramthar: 0, tualchhung: 0 };
    const pr = Number(tithe.pathianRam || 0);
    const rt = Number(tithe.ramthar || 0);
    const tch = Number(tithe.tualchhung || 0);
    lines.push([month, pr, rt, tch, pr + rt + tch].map(escapeCsv).join(','));
  });

  lines.push(['Grand Total', totals.pathianRam, totals.ramthar, totals.tualchhung, totals.grandTotal].map(escapeCsv).join(','));

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `Tithe_Report_${getSanitizedFileNamePart(familyInfo.name)}_${year}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
