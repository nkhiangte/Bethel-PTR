import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { utils, writeFile } from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AddFamilyForm } from './components/AddFamilyForm.tsx';
import { Header } from './components/Header.tsx';
import { TitheTable } from './components/TitheTable.tsx';
import { ImportFamilies } from './components/ImportFamilies.tsx';
import { TitheModal } from './components/TitheModal.tsx';
import { TransferFamilyModal } from './components/TransferFamilyModal.tsx';
import { FamilyContactModal } from './components/FamilyContactModal.tsx';
import { AggregateReport } from './components/AggregateReport.tsx';
import { YearSelection } from './components/YearSelection.tsx';
import { MonthSelection } from './components/MonthSelection.tsx';
import { UpaBialSelection } from './components/UpaBialSelection.tsx';
import { YearlyReport } from './components/YearlyReport.tsx';
import { LoadingSpinner } from './components/LoadingSpinner.tsx';
import { FamilyYearlyReport } from './components/FamilyYearlyReport.tsx';
import { BialYearlyFamilyReport } from './components/BialYearlyFamilyReport.tsx';
import { UserManagement } from './components/UserManagement.tsx';
import { UpaBialSettings } from './components/BialManagement.tsx';
import { AllFamiliesManagement } from './components/AllFamiliesManagement.tsx'; 
import { ImportContributionsModal } from './components/ImportContributionsModal.tsx';
import { SearchBar } from './components/SearchBar.tsx';
import { InstallPWAButton } from './components/InstallPWAButton.tsx';
import { DashboardAnalytics } from './components/DashboardAnalytics.tsx';
import * as api from './api.ts';
import type { Family, TitheCategory, Tithe, AggregateReportData, FamilyWithTithe, User, BialInfo } from './types.ts';
import { compareFamiliesBySerialNo } from './utils/familySort.ts';
import { exportBialFamilyContributionsExcel, exportBialFamilyContributionsPdf } from './utils/bialExport.ts';

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 11 }, (_, i) => currentYear - 5 + i);

interface AppProps {
    user: User;
    onLogout: () => void;
}

// Helper to safely access localStorage
const getStorageItem = <T,>(key: string, defaultValue: T): T => {
    if (typeof window === 'undefined') return defaultValue;
    const item = localStorage.getItem(key);
    if (!item) return defaultValue;
    try {
        return JSON.parse(item);
    } catch {
        return defaultValue;
    }
};

const ExportIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M19 12v7H5v-7H3v7c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zM13 12.67l2.59-2.58L17 11.5l-5 5-5-5 1.41-1.41L11 12.67V3h2v9.67z"/>
    </svg>
);

const PdfIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm-6.5-2H9v1.5h.5c.28 0 .5-.22.5-.5v-.5zm5 0h-1.5v1.5H15v-1c0-.28-.22-.5-.5-.5zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6z"/>
    </svg>
);

const UploadIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z"/>
    </svg>
);


export const App: React.FC<AppProps> = ({ user, onLogout }) => {
  const { assignedBial, isAdmin } = user;
  
  const [upaBials, setUpaBials] = useState<string[]>([]);
  const [currentYearBials, setCurrentYearBials] = useState<string[]>([]);
  const [isLoadingBials, setIsLoadingBials] = useState(false);
  
  // Initialize state from localStorage where appropriate to persist across refreshes
  const [selectedYear, setSelectedYear] = useState<number | null>(() => getStorageItem('selectedYear', null));
  const [selectedMonth, setSelectedMonth] = useState<string | null>(() => getStorageItem('selectedMonth', null));
  const [selectedUpaBial, setSelectedUpaBial] = useState<string | null>(() => assignedBial || getStorageItem('selectedUpaBial', null));
  
  const [families, setFamilies] = useState<FamilyWithTithe[]>([]);
  const [monthlyReportData, setMonthlyReportData] = useState<AggregateReportData | null>(null);
  const [yearlyReportData, setYearlyReportData] = useState<AggregateReportData | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [currentBialInfo, setCurrentBialInfo] = useState<BialInfo | null>(null);
  
  const [familyForModal, setFamilyForModal] = useState<FamilyWithTithe | null>(null);
  const [familyToTransfer, setFamilyToTransfer] = useState<Family | null>(null);
  const [familyForContact, setFamilyForContact] = useState<FamilyWithTithe | null>(null);
  const [familyForReport, setFamilyForReport] = useState<{
    id: string;
    name: string;
    year: number;
    returnView: 'entry' | 'allFamiliesManagement' | 'bialYearlyReport';
  } | null>(null);
  
  // View state: fallback to 'entry' if stored view depends on missing transient data (like reports)
  const [view, setView] = useState<'entry' | 'report' | 'yearlyReport' | 'familyReport' | 'bialYearlyReport' | 'userManagement' | 'upaBialSettings' | 'allFamiliesManagement'>(() => {
    const storedView = getStorageItem('currentView', 'entry');
    const independentViews = ['entry', 'userManagement', 'upaBialSettings', 'allFamiliesManagement'];
    // If the stored view requires data that isn't persisted (reports), revert to entry to avoid blank screens
    if (independentViews.includes(storedView)) return storedView;
    return 'entry';
  });
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bialExportError, setBialExportError] = useState<string | null>(null);
  const [isImportContributionsModalOpen, setIsImportContributionsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [isYearExplicitlyArchived, setIsYearExplicitlyArchived] = useState<boolean>(false);
  const [lockedMonths, setLockedMonths] = useState<string[]>([]);
  const [togglingLockMonth, setTogglingLockMonth] = useState<string | null>(null);


  // Persist selections to localStorage
  useEffect(() => {
    if (selectedYear) localStorage.setItem('selectedYear', JSON.stringify(selectedYear));
    else localStorage.removeItem('selectedYear');
  }, [selectedYear]);

  useEffect(() => {
    if (selectedMonth) localStorage.setItem('selectedMonth', JSON.stringify(selectedMonth));
    else localStorage.removeItem('selectedMonth');
  }, [selectedMonth]);

  useEffect(() => {
    if (selectedUpaBial) localStorage.setItem('selectedUpaBial', JSON.stringify(selectedUpaBial));
    else localStorage.removeItem('selectedUpaBial');
  }, [selectedUpaBial]);

  useEffect(() => {
    localStorage.setItem('currentView', JSON.stringify(view));
  }, [view]);

  // Ensure assignedBial is respected if user profile loads/changes
  useEffect(() => {
    if (assignedBial) {
        setSelectedUpaBial(assignedBial);
    }
  }, [assignedBial]);


  useEffect(() => {
    if (view === 'report' && selectedYear && selectedMonth) {
      const fetchReport = async () => {
        setIsLoading(true);
        try {
          const data = await api.fetchMonthlyReport(selectedYear, selectedMonth);
          setMonthlyReportData(data);
        } catch (e) {
          console.error(e);
        } finally {
          setIsLoading(false);
        }
      };
      fetchReport();
    } else if (view === 'yearlyReport' && selectedYear) {
      const fetchReport = async () => {
        setIsLoading(true);
        try {
          const data = await api.fetchYearlyReport(selectedYear);
          setYearlyReportData(data);
        } catch (e) {
          console.error(e);
        } finally {
          setIsLoading(false);
        }
      };
      fetchReport();
    }
  }, [view, selectedYear, selectedMonth]);

  const handleExportReport = async (type: 'monthly' | 'yearly', format: 'excel' | 'pdf', month?: string) => {
    if (!selectedYear) return;
    setIsExporting(true);
    try {
        const data = type === 'monthly' 
            ? await api.fetchMonthlyReport(selectedYear, month!) 
            : await api.fetchYearlyReport(selectedYear);
        
        const bials = await api.fetchUpaBials(selectedYear);
        const categories = {
            pathianRam: "Pathian Ram",
            ramthar: "Ramthar",
            tualchhung: "Tualchhung"
        };
        const formatCurrency = (value: number) => new Intl.NumberFormat('en-US', { style: 'decimal' }).format(value);

        const grandTotals = { pathianRam: 0, ramthar: 0, tualchhung: 0, total: 0 };
        Object.values(data).forEach((bialData) => {
            grandTotals.pathianRam += bialData.pathianRam;
            grandTotals.ramthar += bialData.ramthar;
            grandTotals.tualchhung += bialData.tualchhung;
            grandTotals.total += bialData.pathianRam + bialData.ramthar + bialData.tualchhung;
        });

        if (format === 'excel') {
            const header = ["Category", ...bials, "Grand Total"];
            const rows = (Object.keys(categories) as (keyof typeof categories)[]).map(catKey => {
                const rowData: (string | number)[] = [categories[catKey]];
                let rowTotal = 0;
                bials.forEach(bial => {
                    const value = data[bial]?.[catKey] ?? 0;
                    rowData.push(value);
                    rowTotal += value;
                });
                rowData.push(rowTotal);
                return rowData;
            });

            const footer: (string | number)[] = ["Total"];
            let overallTotal = 0;
            bials.forEach(bial => {
                const total = data[bial]?.total ?? 0;
                footer.push(total);
                overallTotal += total;
            });
            footer.push(overallTotal);

            const worksheetData = [header, ...rows, footer];
            const worksheet = utils.aoa_to_sheet(worksheetData);
            const workbook = utils.book_new();
            utils.book_append_sheet(workbook, worksheet, type === 'monthly' ? "Monthly Report" : "Yearly Report");
            const fileName = type === 'monthly' ? `Tithe_Report_${month}_${selectedYear}.xlsx` : `Tithe_Report_${selectedYear}.xlsx`;
            writeFile(workbook, fileName);
        } else {
            const doc = new jsPDF({ orientation: 'landscape' });
            autoTable(doc, {
                body: [[`${type === 'monthly' ? 'Monthly' : 'Yearly'} Aggregate Report for ${type === 'monthly' ? month + ' ' : ''}${selectedYear}`]],
                theme: 'plain',
                styles: { fontSize: 16, halign: 'center' },
            });

            const head = [['Category', ...bials.map(b => b.replace('Upa Bial ', 'Bial ')), 'Grand Total']];
            const body = (Object.keys(categories) as (keyof typeof categories)[]).map(catKey => {
                const rowData: string[] = [categories[catKey]];
                bials.forEach(bial => {
                    rowData.push(formatCurrency(data[bial]?.[catKey] ?? 0));
                });
                rowData.push(formatCurrency(grandTotals[catKey]));
                return rowData;
            });

            const foot = [[
                'Total', 
                ...bials.map(bial => formatCurrency(data[bial]?.total ?? 0)), 
                formatCurrency(grandTotals.total)
            ]];
            
            autoTable(doc, {
                head: head,
                body: body,
                foot: foot,
                startY: (doc as any).lastAutoTable?.finalY + 2 || 20,
                headStyles: { fillColor: [241, 245, 249], textColor: [48, 63, 84], fontStyle: 'bold' },
                footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
                styles: { halign: 'right', lineColor: [226, 232, 240], lineWidth: 0.1 },
                columnStyles: { 0: { halign: 'left' } },
                alternateRowStyles: { fillColor: [248, 250, 252] }
            });

            const fileName = type === 'monthly' ? `PathianRam_Report_Thla_${month}_${selectedYear}.pdf` : `PathianRam_Report_Kum_${selectedYear}.pdf`;
            doc.save(fileName);
        }
    } catch (e) {
        console.error("Export failed", e);
        alert("Failed to export report.");
    } finally {
        setIsExporting(false);
    }
  };

  const handleExportBialFamilyContributions = useCallback(async (format: 'excel' | 'pdf') => {
    if (!selectedYear || !selectedUpaBial) return;
    setIsExporting(true);
    setBialExportError(null);
    try {
      const [bialFamilies, bialInfo] = await Promise.all([
        api.fetchBialYearlyFamilyData(selectedYear, selectedUpaBial),
        api.fetchBialInfo(selectedYear, selectedUpaBial),
      ]);

      if (bialFamilies.length === 0) {
        setBialExportError(`No families or contributions found for ${selectedUpaBial} in ${selectedYear}.`);
        return;
      }

      if (format === 'excel') {
        exportBialFamilyContributionsExcel(selectedUpaBial, selectedYear, bialFamilies, bialInfo);
      } else {
        exportBialFamilyContributionsPdf(selectedUpaBial, selectedYear, bialFamilies, bialInfo);
      }
    } catch (e) {
      console.error('Failed to export Upa Bial family contributions:', e);
      setBialExportError(`Failed to export ${selectedUpaBial} family contributions.`);
    } finally {
      setIsExporting(false);
    }
  }, [selectedYear, selectedUpaBial]);

  const clearSelections = useCallback(() => {
    setSelectedYear(null);
    setSelectedMonth(null);
    if (!assignedBial) setSelectedUpaBial(null);
    setFamilies([]);
    setMonthlyReportData(null);
    setYearlyReportData(null);
    setFamilyForReport(null);
    setCurrentBialInfo(null);
    setView('entry');
    setError(null);
    setSearchTerm('');
    setIsYearExplicitlyArchived(false); 
    setLockedMonths([]);

    // Clear localStorage
    localStorage.removeItem('selectedYear');
    localStorage.removeItem('selectedMonth');
    localStorage.removeItem('selectedUpaBial');
    localStorage.removeItem('currentView');
  }, [assignedBial]);

  useEffect(() => {
    const loadCurrentYearBials = async () => {
        try {
            const fetchedBials = await api.fetchUpaBials(currentYear);
            setCurrentYearBials(fetchedBials);
        } catch (e) {
            console.error("Failed to fetch Upa Bials list for current year", e);
        }
    };
    loadCurrentYearBials();
  }, []);

  useEffect(() => {
    if (selectedYear) {
      const loadYearData = async () => {
        setIsLoadingBials(true);
        try {
            const [fetchedBials, archivedStatus, fetchedLockedMonths] = await Promise.all([
                api.fetchUpaBials(selectedYear),
                api.fetchArchiveStatus(selectedYear),
                api.fetchLockedMonths(selectedYear)
            ]);
            setUpaBials(fetchedBials);
            setIsYearExplicitlyArchived(archivedStatus);
            setLockedMonths(fetchedLockedMonths);
        } catch (e) {
            console.error(`Failed to load year data:`, e);
        } finally {
            setIsLoadingBials(false);
        }
      };
      loadYearData();
    }
  }, [selectedYear]);

  useEffect(() => {
    if (selectedYear && selectedMonth && selectedUpaBial) {
      const fetchFam = async () => {
        setIsLoading(true);
        try {
          const fetchedFamilies = await api.fetchFamilies(selectedYear, selectedMonth, selectedUpaBial);
          setFamilies(fetchedFamilies);
        } catch (e) {
          console.error(e);
        } finally {
          setIsLoading(false);
        }
      };
      fetchFam();
    }
  }, [selectedYear, selectedMonth, selectedUpaBial]);

  const isYearLocked = useMemo(() => {
    if (selectedYear === null) return false;
    return selectedYear < currentYear || isYearExplicitlyArchived;
  }, [selectedYear, currentYear, isYearExplicitlyArchived]);

  const isSelectedMonthLocked = useMemo(() => {
    if (!selectedMonth) return false;
    return lockedMonths.includes(selectedMonth);
  }, [selectedMonth, lockedMonths]);

  const isDataEntryLocked = isYearLocked || isSelectedMonthLocked;

  const handleToggleMonthLock = useCallback(async (month: string, shouldLock: boolean) => {
    if (!selectedYear || !isAdmin || isYearLocked) return;
    setTogglingLockMonth(month);
    setBialExportError(null);
    try {
      const updated = await api.setMonthLockStatus(selectedYear, month, shouldLock);
      setLockedMonths(updated);
    } catch (e) {
      console.error('Failed to update month lock status:', e);
      setBialExportError(`Failed to ${shouldLock ? 'lock' : 'unlock'} ${month}.`);
    } finally {
      setTogglingLockMonth(null);
    }
  }, [selectedYear, isAdmin, isYearLocked]);

  const handleAddFamily = useCallback(async (name: string, phone?: string | null) => {
    if (!selectedYear || !selectedMonth || !selectedUpaBial || isDataEntryLocked) return;
    setIsLoading(true);
    try {
      await api.addFamily(selectedYear, selectedMonth, selectedUpaBial, name.trim(), phone);
      const updatedFamilies = await api.fetchFamilies(selectedYear, selectedMonth, selectedUpaBial);
      setFamilies(updatedFamilies);
    } catch (e: any) {
      alert(e.message || 'Failed to add family.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedYear, selectedMonth, selectedUpaBial, isDataEntryLocked]);

  const handleImportFamilies = useCallback(async (familiesToImport: { name: string; ipSerialNo: number | null; phone?: string | null }[], onResult: (message: string) => void) => {
    if (!selectedYear || !selectedUpaBial || isDataEntryLocked) return;
    setIsLoading(true);
    try {
        const { added, skipped, reactivated, updated } = await api.importFamilies(selectedYear, selectedUpaBial, familiesToImport);
        let message = '';
        if (added > 0) message += `${added} new families added. `;
        if (reactivated > 0) message += `${reactivated} previously unassigned families reactivated. `;
        if (updated > 0) message += `${updated} phone numbers updated. `;
        if (skipped > 0) message += `${skipped} families skipped (already in this Bial).`;
        
        if (!message) message = 'No changes made.';
        
        onResult(message);
        if (selectedMonth) {
            const updatedList = await api.fetchFamilies(selectedYear, selectedMonth, selectedUpaBial);
            setFamilies(updatedList);
        }
    } catch (e) {
        alert('Import failed.');
    } finally {
        setIsLoading(false);
    }
  }, [selectedYear, selectedMonth, selectedUpaBial, isDataEntryLocked]);

  const handleUpdateFamilyPhone = useCallback(async (familyId: string, phone: string | null) => {
    await api.updateFamilyDetails(familyId, { phone });
    setFamilies(prev => prev.map(f => f.id === familyId ? { ...f, phone } : f));
    setFamilyForContact(prev => (prev && prev.id === familyId ? { ...prev, phone } : prev));
  }, []);

  const handleImportContributions = useCallback(async (
    year: number,
    month: string,
    upaBial: string,
    data: { name: string; ipSerialNo: number | null; phone?: string | null; tithe: Tithe }[]
  ) => {
    const res = await api.importContributions(year, month, upaBial, data);
    if (selectedYear === year && selectedMonth === month && selectedUpaBial === upaBial) {
      const refreshed = await api.fetchFamilies(year, month, upaBial);
      setFamilies(refreshed);
    }
    return res;
  }, [selectedYear, selectedMonth, selectedUpaBial]);

  const handleTitheChange = useCallback(async (familyId: string, category: TitheCategory, value: number) => {
    if (!selectedYear || !selectedMonth || !selectedUpaBial || isDataEntryLocked) return;
    setFamilies(prev => prev.map(f => f.id === familyId ? { ...f, tithe: { ...f.tithe, [category]: value } } : f));
    await api.updateTithe(selectedYear, selectedMonth, selectedUpaBial, familyId, category, value);
  }, [selectedYear, selectedMonth, selectedUpaBial, isDataEntryLocked]);
  
  const handleRemoveFamily = useCallback(async (familyId: string, year: number) => {
    if (isDataEntryLocked) return;
    setFamilies(prev => prev.filter(f => f.id !== familyId));
    await api.removeFamily(familyId, year);
  }, [isDataEntryLocked]);

  const handleBulkRemoveFamilies = useCallback(async (familyIds: string[]) => {
    if (!selectedYear || isDataEntryLocked) return;
    setIsLoading(true);
    try {
        await api.bulkRemoveFamilies(familyIds, selectedYear);
        setFamilies(prev => prev.filter(f => !familyIds.includes(f.id)));
    } catch (e) {
        alert('Failed to delete selected records.');
    } finally {
        setIsLoading(false);
    }
  }, [selectedYear, isDataEntryLocked]);

  const handleUnassignFamily = useCallback(async (familyId: string) => {
    if (isDataEntryLocked) return;
    setFamilies(prev => prev.filter(f => f.id !== familyId));
    await api.unassignFamilyFromBial(familyId);
  }, [isDataEntryLocked]);

  const handleOpenTitheModal = (family: FamilyWithTithe) => setFamilyForModal(family);
  const handleCloseTitheModal = () => setFamilyForModal(null);

  const handleSaveTitheModal = useCallback(async (familyId: string, newTithe: Tithe) => {
    if (!selectedYear || !selectedMonth || !selectedUpaBial || isDataEntryLocked) return;
    setFamilies(prev => prev.map(f => f.id === familyId ? { ...f, tithe: newTithe } : f));
    await api.updateTithe(selectedYear, selectedMonth, selectedUpaBial, familyId, newTithe);
    handleCloseTitheModal();
  }, [selectedYear, selectedMonth, selectedUpaBial, isDataEntryLocked]);

  const handleTransferFamily = useCallback(async (familyId: string, destinationBial: string) => {
    setIsLoading(true);
    try {
        await api.transferFamily(familyId, destinationBial);
        if (selectedUpaBial && selectedUpaBial !== destinationBial) {
            setFamilies(prev => prev.filter(f => f.id !== familyId));
        }
        setFamilyToTransfer(null);
    } catch (e: any) {
        alert('Transfer failed.');
    } finally {
        setIsLoading(false);
    }
  }, [selectedUpaBial]);
  
  const handleClearTithe = useCallback(async (familyId: string) => {
      if (!selectedYear || !selectedMonth || !selectedUpaBial || isDataEntryLocked) return;
      
      const zeroTithe = { pathianRam: 0, ramthar: 0, tualchhung: 0 };
      setFamilies(prev => prev.map(f => f.id === familyId ? { ...f, tithe: zeroTithe } : f));
      await api.updateTithe(selectedYear, selectedMonth, selectedUpaBial, familyId, zeroTithe);
  }, [selectedYear, selectedMonth, selectedUpaBial, isDataEntryLocked]);

  const filteredFamilies = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const list = query
      ? families.filter(f => f.name.toLowerCase().includes(query))
      : [...families];
    return list.sort(compareFamiliesBySerialNo);
  }, [families, searchTerm]);

  const renderContent = () => {
    if (view === 'report' && monthlyReportData) return <AggregateReport data={monthlyReportData} upaBials={upaBials} month={selectedMonth!} year={selectedYear!} onBack={() => setView('entry')} onGoToDashboard={clearSelections} />;
    if (view === 'yearlyReport' && yearlyReportData) return <YearlyReport data={yearlyReportData} upaBials={upaBials} year={selectedYear!} onBack={() => setView('entry')} onGoToDashboard={clearSelections} />;
    if (view === 'familyReport' && familyForReport) {
      return (
        <FamilyYearlyReport
          familyId={familyForReport.id}
          year={familyForReport.year}
          availableYears={YEARS}
          onBack={() => setView(familyForReport.returnView)}
          onGoToDashboard={clearSelections}
        />
      );
    }
    if (view === 'bialYearlyReport') {
      return (
        <BialYearlyFamilyReport
          year={selectedYear!}
          upaBial={selectedUpaBial!}
          onBack={() => setView('entry')}
          onGoToDashboard={clearSelections}
          onViewFamilyReport={(f) => {
            setFamilyForReport({ ...f, year: selectedYear || currentYear, returnView: 'bialYearlyReport' });
            setView('familyReport');
          }}
        />
      );
    }
    if (view === 'userManagement') return <UserManagement currentUser={user} upaBials={currentYearBials} onBack={() => setView('entry')} onGoToDashboard={clearSelections} />;
    if (view === 'upaBialSettings') return <UpaBialSettings onBack={() => setView('entry')} onGoToDashboard={clearSelections} currentYear={currentYear} years={YEARS} />;
    if (view === 'allFamiliesManagement') {
      return (
        <AllFamiliesManagement
          onBack={() => setView('entry')}
          onGoToDashboard={clearSelections}
          upaBials={currentYearBials}
          currentYear={selectedYear || currentYear}
          years={YEARS}
          onOpenTransferModal={setFamilyToTransfer}
          onViewFamilyReport={(f, reportYear) => {
            setFamilyForReport({ ...f, year: reportYear, returnView: 'allFamiliesManagement' });
            setView('familyReport');
          }}
        />
      );
    }

    if (!selectedYear) {
      return (
        <div>
          <YearSelection years={YEARS} onSelectYear={setSelectedYear} />
          <DashboardAnalytics
            years={YEARS}
            currentYear={currentYear}
            assignedBial={assignedBial}
            isAdmin={isAdmin}
          />
        </div>
      );
    }
    if (isAdmin && !selectedUpaBial) return <UpaBialSelection upaBials={upaBials} onSelectBial={(bial) => { setBialExportError(null); setSelectedUpaBial(bial); }} onBack={() => setSelectedYear(null)} onGoToDashboard={clearSelections} />;
    if (!selectedMonth) return <MonthSelection months={MONTHS} year={selectedYear} upaBial={selectedUpaBial} currentYear={currentYear} onSelectMonth={(m) => { setBialExportError(null); setSelectedMonth(m); }} onBack={() => { setBialExportError(null); isAdmin ? setSelectedUpaBial(null) : setSelectedYear(null); }} onGoToDashboard={clearSelections} onOpenImportModal={() => setIsImportContributionsModalOpen(true)} isDataEntryLocked={isDataEntryLocked} isYearLocked={isYearLocked} lockedMonths={lockedMonths} onToggleMonthLock={handleToggleMonthLock} togglingLockMonth={togglingLockMonth} isAdmin={isAdmin} onExportReport={handleExportReport} onExportBialContributions={handleExportBialFamilyContributions} exportMessage={bialExportError} onViewYearlyReport={() => setView('yearlyReport')} isExporting={isExporting} />;

    return (
        <div className="printable-area">
            <div className="mb-8 p-4 bg-[#0a182e] border border-slate-800 rounded-lg no-print flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                    <h3 className="text-xl font-bold text-white">{selectedUpaBial} &ndash; {selectedMonth} {selectedYear}</h3>
                    <p className="text-slate-300">
                        {isSelectedMonthLocked
                            ? 'This month is locked by Admin and cannot be edited.'
                            : isYearLocked
                                ? 'This year is locked and cannot be edited.'
                                : 'Thawhlawm chhunluhna'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    {isAdmin && !isYearLocked && selectedMonth && (
                        <button
                            type="button"
                            onClick={() => handleToggleMonthLock(selectedMonth, !isSelectedMonthLocked)}
                            disabled={togglingLockMonth === selectedMonth}
                            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors disabled:opacity-50 ${
                                isSelectedMonthLocked
                                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                                    : 'bg-slate-800 text-amber-300 border border-amber-500/40 hover:bg-slate-700'
                            }`}
                        >
                            {togglingLockMonth === selectedMonth
                                ? 'Updating...'
                                : isSelectedMonthLocked
                                    ? 'Unlock Month'
                                    : 'Lock Month'}
                        </button>
                    )}
                    <button onClick={() => setSelectedMonth(null)} className="bg-slate-800 text-white border border-slate-700 px-4 py-2 rounded-lg hover:bg-slate-700 transition-colors">Back</button>
                </div>
            </div>
            {bialExportError && (
                <div className="mb-6 p-3 rounded-lg bg-amber-950/70 border border-amber-700/60 text-amber-200 text-sm text-center no-print">
                    {bialExportError}
                </div>
            )}
            
            <div className="flex flex-col-reverse md:flex-row gap-6 mb-6 no-print">
                <div className="flex-grow">
                    <AddFamilyForm onAddFamily={handleAddFamily} isDisabled={isDataEntryLocked} />
                </div>
                <div className="flex-shrink-0 flex flex-col sm:flex-row gap-2">
                    <ImportFamilies onImport={handleImportFamilies} isDisabled={isDataEntryLocked} />
                    <button 
                        onClick={() => setIsImportContributionsModalOpen(true)} 
                        className="w-full sm:w-auto flex items-center justify-center gap-2 bg-teal-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-teal-700 disabled:bg-slate-700 disabled:text-slate-400" 
                        disabled={isDataEntryLocked}
                    >
                        <UploadIcon className="w-5 h-5"/> Contributions
                    </button>
                </div>
            </div>

            <div className="mb-4 no-print"><SearchBar searchTerm={searchTerm} onSearchTermChange={setSearchTerm} /></div>
            <TitheTable
                families={filteredFamilies}
                isLoading={isLoading}
                onTitheChange={handleTitheChange}
                onRemoveFamily={handleRemoveFamily}
                onUnassignFamily={handleUnassignFamily}
                onBulkRemoveFamilies={handleBulkRemoveFamilies}
                onUpdateFamilyName={(id, name) => {
                    api.updateFamilyDetails(id, { name });
                    setFamilies(prev => prev.map(f => f.id === id ? { ...f, name } : f));
                }}
                onUpdateIpSerialNo={(id, s) => {
                    api.updateFamilyDetails(id, { ipSerialNo: s });
                    setFamilies(prev => prev.map(f => f.id === id ? { ...f, ipSerialNo: s } : f));
                }}
                onUpdatePhone={handleUpdateFamilyPhone}
                onOpenTitheModal={handleOpenTitheModal}
                onOpenTransferModal={async (f) => { const full = await api.fetchFamilyById(f.id); if (full) setFamilyToTransfer(full); }}
                onOpenContactModal={setFamilyForContact}
                onClearTithe={handleClearTithe}
                onViewFamilyReport={f => {
                  setFamilyForReport({ ...f, year: selectedYear || currentYear, returnView: 'entry' });
                  setView('familyReport');
                }}
                currentYear={currentYear}
                selectedYear={selectedYear!}
                isDataEntryLocked={isDataEntryLocked}
            />
            <div className="mt-8 flex flex-wrap justify-center gap-4 no-print">
                 <button onClick={() => setView('report')} className="bg-sky-600 text-white px-6 py-2 rounded-lg hover:bg-sky-700">Monthly Report</button>
                 {isAdmin && (
                     <>
                        <button 
                            onClick={() => handleExportReport('monthly', 'excel', selectedMonth!)} 
                            disabled={isExporting}
                            className="flex items-center gap-2 bg-amber-600 text-white px-6 py-2 rounded-lg hover:bg-amber-700 disabled:opacity-50 transition-colors"
                        >
                            <ExportIcon className="w-5 h-5" />
                            <span>Monthly Excel</span>
                        </button>
                        <button 
                            onClick={() => handleExportReport('monthly', 'pdf', selectedMonth!)} 
                            disabled={isExporting}
                            className="flex items-center gap-2 bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                        >
                            <PdfIcon className="w-5 h-5" />
                            <span>Monthly PDF</span>
                        </button>
                     </>
                 )}
                 <button onClick={() => setView('bialYearlyReport')} className="bg-sky-600 text-white px-6 py-2 rounded-lg hover:bg-sky-700">Bial Yearly Report</button>
            </div>
        </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#071529] via-[#040b18] to-black font-sans text-white">
      <div className="container mx-auto px-4 py-8 max-w-7xl">
         {/* Top bar with user info and logout */}
        <div className="flex flex-col sm:flex-row justify-end items-center mb-4 no-print gap-4">
             <div className="flex items-center gap-4 flex-wrap justify-center">
                <span className="text-slate-200 font-medium text-sm sm:text-base">
                    Hello, {user.displayName} {user.assignedBial ? `(${user.assignedBial})` : '(Admin)'}
                </span>
                
                {isAdmin && (
                    <div className="flex gap-2">
                         <button onClick={() => setView('userManagement')} className="text-xs sm:text-sm bg-indigo-900/70 text-white border border-indigo-700/60 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded hover:bg-indigo-800 transition-colors">Users</button>
                         <button onClick={() => setView('upaBialSettings')} className="text-xs sm:text-sm bg-purple-900/70 text-white border border-purple-700/60 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded hover:bg-purple-800 transition-colors">Settings</button>
                         <button onClick={() => setView('allFamiliesManagement')} className="text-xs sm:text-sm bg-teal-900/70 text-white border border-teal-700/60 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded hover:bg-teal-800 transition-colors">All Families</button>
                    </div>
                )}
                 <InstallPWAButton />
                 <button onClick={onLogout} className="text-sm text-red-400 hover:text-red-300 underline">Logout</button>
             </div>
        </div>

        <Header onLogoClick={clearSelections} />
        
        <main className="mt-8">
             {renderContent()}
        </main>

         {familyForModal && (
            <TitheModal
                family={familyForModal}
                onClose={handleCloseTitheModal}
                onSave={handleSaveTitheModal}
                isYearLocked={isDataEntryLocked}
            />
        )}

        {familyToTransfer && (
            <TransferFamilyModal
               family={familyToTransfer}
               upaBials={currentYearBials}
               onClose={() => setFamilyToTransfer(null)}
               onTransfer={handleTransferFamily}
               isYearLocked={isDataEntryLocked}
            />
        )}
        
        {familyForContact && (
            <FamilyContactModal
                family={familyForContact}
                onClose={() => setFamilyForContact(null)}
                onSavePhone={isDataEntryLocked ? undefined : handleUpdateFamilyPhone}
                isEditable={!isDataEntryLocked}
                onViewFamilyReport={(f) => {
                    setFamilyForReport({ ...f, year: selectedYear || currentYear, returnView: 'entry' });
                    setView('familyReport');
                }}
            />
        )}

        {isImportContributionsModalOpen && selectedYear && (
            <ImportContributionsModal
                year={selectedYear}
                upaBials={currentYearBials}
                selectedBial={selectedUpaBial}
                onClose={() => setIsImportContributionsModalOpen(false)}
                onImport={handleImportContributions}
                isYearLocked={isYearLocked}
                lockedMonths={lockedMonths}
            />
        )}
      </div>
    </div>
  );
};