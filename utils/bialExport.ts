import { utils, writeFile } from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BialInfo, YearlyFamilyTotal } from '../types.ts';

const formatIndianNumber = (value: number): string =>
    new Intl.NumberFormat('en-IN').format(value);

const computeTotals = (families: YearlyFamilyTotal[]) => {
    return families.reduce(
        (acc, f) => {
            const ptr = Number(f.tithe.pathianRam || 0);
            const rt = Number(f.tithe.ramthar || 0);
            const tch = Number(f.tithe.tualchhung || 0);
            acc.pathianRam += ptr;
            acc.ramthar += rt;
            acc.tualchhung += tch;
            acc.grandTotal += ptr + rt + tch;
            return acc;
        },
        { pathianRam: 0, ramthar: 0, tualchhung: 0, grandTotal: 0 }
    );
};

export const exportBialFamilyContributionsExcel = (
    upaBial: string,
    year: number,
    families: YearlyFamilyTotal[],
    bialInfo?: BialInfo | null
): void => {
    const totals = computeTotals(families);
    const vawngtuNames = (bialInfo?.vawngtu || []).map(v => v.name.trim()).filter(Boolean);

    const sheetRows: (string | number)[][] = [
        [`${upaBial} (${year})`],
    ];
    if (vawngtuNames.length > 0) {
        sheetRows.push([`Bialtu : ${vawngtuNames.join(' & ')}`]);
    }
    sheetRows.push([]);
    sheetRows.push(['Sl No.', 'Hming', 'PTR', 'RT', 'TCH', 'Total']);

    families.forEach(family => {
        const ptr = Number(family.tithe.pathianRam || 0);
        const rt = Number(family.tithe.ramthar || 0);
        const tch = Number(family.tithe.tualchhung || 0);
        const rowTotal = ptr + rt + tch;
        sheetRows.push([
            family.ipSerialNo ?? '',
            family.name,
            ptr,
            rt,
            tch,
            rowTotal,
        ]);
    });

    sheetRows.push([
        '',
        'TOTAL',
        totals.pathianRam,
        totals.ramthar,
        totals.tualchhung,
        totals.grandTotal,
    ]);

    const worksheet = utils.aoa_to_sheet(sheetRows);
    worksheet['!cols'] = [
        { wch: 8 },
        { wch: 30 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 16 },
    ];

    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, worksheet, 'Bial Contributions');
    const safeBial = upaBial.replace(/[^a-zA-Z0-9]+/g, '_');
    writeFile(workbook, `${safeBial}_Family_Contributions_${year}.xlsx`);
};

export const exportBialFamilyContributionsPdf = (
    upaBial: string,
    year: number,
    families: YearlyFamilyTotal[],
    bialInfo?: BialInfo | null
): void => {
    const totals = computeTotals(families);
    const vawngtuNames = (bialInfo?.vawngtu || []).map(v => v.name.trim()).filter(Boolean);

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`${upaBial} — ${year}`, pageWidth / 2, 14, { align: 'center' });

    let startY = 20;
    if (vawngtuNames.length > 0) {
        doc.setFontSize(10.5);
        doc.text(`Bialtu : ${vawngtuNames.join(' & ')}`, pageWidth / 2, 20, { align: 'center' });
        startY = 25;
    }

    const head = [['Sl No.', 'Hming', 'PTR', 'RT', 'TCH', 'Total']];
    const body = families.map(family => {
        const ptr = Number(family.tithe.pathianRam || 0);
        const rt = Number(family.tithe.ramthar || 0);
        const tch = Number(family.tithe.tualchhung || 0);
        const rowTotal = ptr + rt + tch;
        return [
            family.ipSerialNo !== null && family.ipSerialNo !== undefined ? String(family.ipSerialNo) : '',
            family.name,
            formatIndianNumber(ptr),
            formatIndianNumber(rt),
            formatIndianNumber(tch),
            formatIndianNumber(rowTotal),
        ];
    });

    const foot = [[
        '',
        'TOTAL',
        formatIndianNumber(totals.pathianRam),
        formatIndianNumber(totals.ramthar),
        formatIndianNumber(totals.tualchhung),
        formatIndianNumber(totals.grandTotal),
    ]];

    autoTable(doc, {
        head,
        body,
        foot,
        startY,
        theme: 'grid',
        styles: {
            fontSize: 9,
            cellPadding: 2,
            textColor: [15, 23, 42],
            lineColor: [51, 65, 85],
            lineWidth: 0.2,
            halign: 'right',
        },
        headStyles: {
            fillColor: [241, 245, 249],
            textColor: [15, 23, 42],
            fontStyle: 'bold',
            halign: 'center',
        },
        footStyles: {
            fillColor: [241, 245, 249],
            textColor: [15, 23, 42],
            fontStyle: 'bold',
            halign: 'right',
        },
        columnStyles: {
            0: { halign: 'center', cellWidth: 14 },
            1: { halign: 'left' },
            2: { halign: 'right', cellWidth: 26 },
            3: { halign: 'right', cellWidth: 26 },
            4: { halign: 'right', cellWidth: 26 },
            5: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
        },
        didParseCell: (data) => {
            if (data.section === 'foot' && data.column.index === 1) {
                data.cell.styles.halign = 'center';
            }
        },
    });

    const safeBial = upaBial.replace(/[^a-zA-Z0-9]+/g, '_');
    doc.save(`${safeBial}_Family_Contributions_${year}.pdf`);
};
