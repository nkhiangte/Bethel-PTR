import React, { useState, useEffect, useCallback, useMemo } from 'react';
import * as api from '../api.ts';
import type { Family } from '../types.ts';
import { LoadingSpinner } from './LoadingSpinner.tsx';
import { SearchBar } from './SearchBar.tsx';
import { useDebounce } from '../hooks/useDebounce.ts';
import { exportFamilyYearlyExcel, exportFamilyYearlyPdf } from '../utils/familyExport.ts';
import { formatPhoneDisplay, normalizePhoneInput } from '../utils/phone.ts';
import { FamilyContactModal } from './FamilyContactModal.tsx';

const PhoneSmallIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.07 21 3 13.93 3 5a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z"/>
    </svg>
);

// --- Icons ---
const ReportIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zM16 18H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/>
    </svg>
);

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

const TransferIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M8 16H6v-2h2v2zm4-2h-2v2h2v-2zm4-2h-2v2h2v-2zm-6-2H8v2h2v-2zm-4 0H4v2h2v-2zm12-4h-2v2h2V8zm-4 0h-2v2h2V8zm-4-4H8v2h2V4zM4 20h16v-2H4v2zM6 4v2H4V4h2zm12 10h2v-2h-2v2zm-8-8H8v2h2V4zm4 0h2V4h-2v2zm4 0h2V4h-2v2z"/>
        <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14z"/>
        <path d="m14.09 12.41-2.5-2.5.71-.71 1.79 1.8 1.79-1.8.71.71-2.5 2.5zM12 16.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5zm0-8c-1.93 0-3.5 1.57-3.5 3.5s1.57 3.5 3.5 3.5 3.5-1.57 3.5-3.5-1.57-3.5-3.5-3.5z" opacity="0"/>
        <path d="M12.79 13.21 11.29 11.71 9.79 13.21 9.08 12.5 11.29 10.29 13.5 12.5Z"/>
        <path d="M12 7.5c-2.49 0-4.5 2.01-4.5 4.5s2.01 4.5 4.5 4.5 4.5-2.01 4.5-4.5S14.49 7.5 12 7.5zm0 8c-1.93 0-3.5-1.57-3.5-3.5s1.57 3.5 3.5 3.5 3.5 1.57 3.5-3.5-1.57-3.5-3.5-3.5z"/>
    </svg>
);

const UnassignIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M15 17h2v-3h1v-2l-1-5H2l-1 5v2h1v3h2v-3h2v3h2v-3h2v3zm-9 0H4v-3h2v3zm4 0H8v-3h2v3zm4 0h-2v-3h2v3zM3 10h11V6H3l1 4z"/>
    </svg>
);

const EditIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
    </svg>
);

const SaveIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/>
    </svg>
);

const CancelIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/>
    </svg>
);


interface AllFamiliesManagementProps {
    onBack: () => void;
    onGoToDashboard: () => void;
    upaBials: string[];
    currentYear: number;
    years?: number[];
    onOpenTransferModal: (family: Family) => void;
    onViewFamilyReport: (family: { id: string; name: string }, year: number) => void;
}

export const AllFamiliesManagement: React.FC<AllFamiliesManagementProps> = ({ 
    onBack, 
    onGoToDashboard, 
    upaBials: _upaBials, 
    currentYear,
    years,
    onOpenTransferModal,
    onViewFamilyReport,
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [families, setFamilies] = useState<Family[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [exportingKey, setExportingKey] = useState<string | null>(null);

    const [selectedReportYear, setSelectedReportYear] = useState<number>(currentYear);

    const [editingId, setEditingId] = useState<string | null>(null);
    const [editedName, setEditedName] = useState('');
    const [editedSerial, setEditedSerial] = useState('');
    const [editedPhone, setEditedPhone] = useState('');
    const [contactFamily, setContactFamily] = useState<Family | null>(null);

    const yearOptions = useMemo(() => {
        if (years && years.length > 0) return years;
        return Array.from({ length: 11 }, (_, i) => currentYear - 5 + i);
    }, [years, currentYear]);

    const debouncedSearchTerm = useDebounce(searchTerm, 250);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const fetchedFamilies = await api.searchAllFamilies('', selectedReportYear);
            setFamilies(fetchedFamilies);
        } catch (e: unknown) {
            setError('Failed to fetch families. You may not have the required permissions.');
            console.error(e);
        } finally {
            setIsLoading(false);
        }
    }, [selectedReportYear]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const sortedFamilies = useMemo(() => {
        const filterTerm = debouncedSearchTerm.trim().toLowerCase();
        if (!filterTerm) return families;
        return families.filter(family =>
            family.name.toLowerCase().includes(filterTerm) ||
            family.ipSerialNo?.toString().includes(filterTerm) ||
            family.phone?.toLowerCase().includes(filterTerm)
        );
    }, [families, debouncedSearchTerm]);

    const handleViewFamilyReport = (familyId: string, familyName: string) => {
        onViewFamilyReport({ id: familyId, name: familyName }, selectedReportYear);
    };

    const handleQuickExport = async (family: Family, format: 'excel' | 'pdf') => {
        const key = `${family.id}_${format}`;
        setExportingKey(key);
        setError(null);
        try {
            const { data, familyInfo } = await api.fetchFamilyYearlyData(selectedReportYear, family.id);
            if (format === 'excel') {
                exportFamilyYearlyExcel(familyInfo, selectedReportYear, data);
            } else {
                exportFamilyYearlyPdf(familyInfo, selectedReportYear, data);
            }
        } catch (e: unknown) {
            console.error(e);
            setError(`Failed to export ${selectedReportYear} contributions for ${family.name}.`);
        } finally {
            setExportingKey(null);
        }
    };

    const handleUnassignFamily = async (familyId: string, familyName: string) => {
        if (window.confirm(`I chiang chiah em, chhungkua "${familyName}" hi Upa Bial atanga hmet chhuak (unassign) i duh takzet em? Hei hian an thawhlawm chhunluh tawhte a rawn paih tel dawn lo, mahse Upa Bial dangah sawn an nih hma chu a lang tawh lo ang.`)) {
            setIsLoading(true);
            setError(null);
            try {
                await api.unassignFamilyFromBial(familyId);
                fetchData();
            } catch (e: unknown) {
                const message = e instanceof Error ? e.message : 'Failed to unassign family.';
                setError(message);
                console.error(e);
            } finally {
                setIsLoading(false);
            }
        }
    };

    const handleEditClick = (family: Family) => {
        setEditingId(family.id);
        setEditedName(family.name);
        setEditedSerial(family.ipSerialNo?.toString() ?? '');
        setEditedPhone(family.phone ?? '');
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setEditedName('');
        setEditedSerial('');
        setEditedPhone('');
    };

    const handleSavePhoneFromModal = async (familyId: string, phone: string | null) => {
        await api.updateFamilyDetails(familyId, { phone });
        setFamilies(prev => prev.map(f => f.id === familyId ? { ...f, phone } : f));
        setContactFamily(prev => (prev && prev.id === familyId ? { ...prev, phone } : prev));
    };

    const handleSaveEdit = async (familyId: string) => {
        const trimmedName = editedName.trim();
        if (!trimmedName) {
            setError('Family name cannot be empty.');
            return;
        }

        const newSerial = editedSerial.trim() === '' ? null : parseInt(editedSerial, 10);
        if (isNaN(newSerial as number) && newSerial !== null) {
            setError('Serial number must be a valid number.');
            return;
        }

        const trimmedPhone = editedPhone.trim();
        const newPhone = trimmedPhone === '' ? null : normalizePhoneInput(trimmedPhone);
        if (trimmedPhone !== '' && !newPhone) {
            setError('Please enter a valid phone number.');
            return;
        }

        setIsLoading(true);
        setError(null);
        try {
            await api.updateFamilyDetails(familyId, {
                name: trimmedName,
                ipSerialNo: newSerial,
                phone: newPhone,
            });
            setEditingId(null);
            fetchData();
        } catch {
            setError("Failed to update family details.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-white">Manage All Families</h2>
                    <p className="text-slate-300">Search families across all Upa Bials. Click any family name to call or WhatsApp, or use the actions to view and export reports.</p>
                </div>
                 <div className="flex flex-wrap gap-3">
                     <button
                        onClick={onGoToDashboard}
                        className="flex items-center gap-2 bg-slate-800 text-white border border-slate-700 font-semibold px-4 py-2.5 rounded-lg hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#040b18] focus:ring-slate-500 transition-colors whitespace-nowrap shrink-0"
                    >
                         <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                          <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
                        </svg>
                        <span>Dashboard</span>
                    </button>
                    <button
                        onClick={onBack}
                        className="bg-slate-800 text-white border border-slate-700 font-semibold px-5 py-2.5 rounded-lg hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#040b18] focus:ring-slate-500 transition-colors whitespace-nowrap shrink-0"
                    >
                        &larr; Back
                    </button>
                 </div>
            </div>

            <div className="mb-4">
                <SearchBar searchTerm={searchTerm} onSearchTermChange={setSearchTerm} />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 mb-4">
                <div className="flex items-center gap-2">
                    <label htmlFor="all-families-export-year" className="text-sm font-semibold text-slate-200 whitespace-nowrap">
                        Contribution Year
                    </label>
                    <select
                        id="all-families-export-year"
                        value={selectedReportYear}
                        onChange={(e) => setSelectedReportYear(parseInt(e.target.value, 10))}
                        className="px-3 py-2 text-sm font-semibold text-white bg-[#0e1f38] border border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    >
                        {yearOptions.map(yr => (
                            <option key={yr} value={yr}>{yr}</option>
                        ))}
                    </select>
                </div>
            </div>

            {isLoading ? <LoadingSpinner message="Searching families..." /> :
            <>
                {error && <div className="text-center p-4 mb-4 bg-red-950/80 text-red-200 rounded-lg border border-red-800">{error}</div>}
                
                {sortedFamilies.length === 0 ? (
                    <div className="text-center p-8 text-slate-300">No families found matching your search.</div>
                ) : (
                    <div className="bg-[#0a1628] rounded-lg shadow-md overflow-hidden border border-slate-800">
                        <div className="overflow-x-auto">
                            <table className="w-full divide-y divide-slate-800">
                                <thead className="bg-[#0f223d]">
                                    <tr>
                                        <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">S/N</th>
                                        <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">Chhungkua</th>
                                        <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">Current Upa Bial</th>
                                        <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-slate-200 uppercase tracking-wider">{selectedReportYear} Total</th>
                                        <th scope="col" className="px-4 py-3 text-center text-xs font-bold text-slate-200 uppercase tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-[#081222] divide-y divide-slate-800">
                                    {sortedFamilies.map(family => (
                                        <tr key={family.id} className="hover:bg-[#102442] transition-colors duration-150">
                                            <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-300 tabular-nums">
                                                {editingId === family.id ? (
                                                    <input 
                                                        type="text" 
                                                        value={editedSerial} 
                                                        onChange={(e) => setEditedSerial(e.target.value.replace(/[^0-9]/g, ''))}
                                                        className="w-20 bg-[#0e1f38] text-white border border-slate-600 rounded px-2 py-1 focus:ring-2 focus:ring-amber-500 outline-none"
                                                        placeholder="N/A"
                                                    />
                                                ) : (
                                                    family.ipSerialNo ?? <span className="text-slate-500 italic">N/A</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-sm font-medium text-white max-w-[14rem] sm:max-w-xs md:max-w-sm">
                                                {editingId === family.id ? (
                                                    <div className="flex flex-col gap-1.5">
                                                        <input 
                                                            type="text" 
                                                            value={editedName} 
                                                            onChange={(e) => setEditedName(e.target.value)}
                                                            placeholder="Family name"
                                                            className="w-full max-w-xs bg-[#0e1f38] text-white border border-slate-600 rounded px-2 py-1 focus:ring-2 focus:ring-amber-500 outline-none"
                                                        />
                                                        <input
                                                            type="tel"
                                                            inputMode="tel"
                                                            value={editedPhone}
                                                            onChange={(e) => setEditedPhone(e.target.value)}
                                                            placeholder="Phone number"
                                                            className="w-full max-w-xs bg-[#0e1f38] text-white placeholder-slate-400 border border-slate-600 rounded px-2 py-1 focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                                                        />
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setContactFamily(family)}
                                                        className="group/link flex flex-col w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
                                                        title={
                                                            family.phone
                                                                ? `Call or WhatsApp ${family.name} (${formatPhoneDisplay(family.phone)})`
                                                                : `Add phone number or view options for ${family.name}`
                                                        }
                                                    >
                                                        <span className="inline-flex items-center gap-1.5 max-w-full">
                                                            <span className="truncate font-semibold text-white group-hover/link:text-amber-400 group-hover/link:underline">
                                                                {family.name}
                                                            </span>
                                                            {family.phone && (
                                                                <PhoneSmallIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                                            )}
                                                        </span>
                                                        {family.phone && (
                                                            <span className="text-xs text-slate-400 group-hover/link:text-slate-300 tabular-nums truncate">
                                                                {formatPhoneDisplay(family.phone)}
                                                            </span>
                                                        )}
                                                    </button>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-200">{family.currentBial || <span className="text-slate-500 italic">Not Assigned</span>}</td>
                                            <td className="px-4 py-3 whitespace-nowrap text-sm text-right tabular-nums">
                                                {(family.yearTotal ?? 0) > 0 ? (
                                                    <span className="font-semibold text-emerald-400">
                                                        {new Intl.NumberFormat('en-IN').format(family.yearTotal || 0)}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-500">0</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap text-center text-sm font-medium">
                                                <div className="flex items-center justify-center gap-1.5">
                                                    {editingId === family.id ? (
                                                        <>
                                                            <button 
                                                                onClick={() => handleSaveEdit(family.id)} 
                                                                className="p-2 text-emerald-400 hover:bg-emerald-950/80 rounded-full transition-colors" 
                                                                title="Save Changes"
                                                            >
                                                                <SaveIcon className="w-5 h-5" />
                                                            </button>
                                                            <button 
                                                                onClick={handleCancelEdit} 
                                                                className="p-2 text-rose-400 hover:bg-rose-950/80 rounded-full transition-colors" 
                                                                title="Cancel Edit"
                                                            >
                                                                <CancelIcon className="w-5 h-5" />
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <button 
                                                                onClick={() => handleViewFamilyReport(family.id, family.name)} 
                                                                className="p-2 text-slate-200 hover:bg-slate-800 rounded-full transition-colors" 
                                                                title={`View & Export ${selectedReportYear} Report`}
                                                                aria-label={`View yearly report for ${family.name}`}
                                                            >
                                                                <ReportIcon className="w-5 h-5" />
                                                            </button>
                                                            <button 
                                                                onClick={() => handleQuickExport(family, 'excel')}
                                                                disabled={exportingKey === `${family.id}_excel`}
                                                                className="p-2 text-emerald-400 hover:bg-emerald-950/80 rounded-full transition-colors disabled:opacity-50" 
                                                                title={`Export ${selectedReportYear} Excel for ${family.name}`}
                                                                aria-label={`Export ${selectedReportYear} Excel for ${family.name}`}
                                                            >
                                                                <ExportIcon className="w-5 h-5" />
                                                            </button>
                                                            <button 
                                                                onClick={() => handleQuickExport(family, 'pdf')}
                                                                disabled={exportingKey === `${family.id}_pdf`}
                                                                className="p-2 text-rose-400 hover:bg-rose-950/80 rounded-full transition-colors disabled:opacity-50" 
                                                                title={`Export ${selectedReportYear} PDF for ${family.name}`}
                                                                aria-label={`Export ${selectedReportYear} PDF for ${family.name}`}
                                                            >
                                                                <PdfIcon className="w-5 h-5" />
                                                            </button>
                                                            <button 
                                                                onClick={() => handleEditClick(family)} 
                                                                className="p-2 text-amber-400 hover:bg-amber-950/80 rounded-full transition-colors" 
                                                                title="Edit Family Info"
                                                            >
                                                                <EditIcon className="w-5 h-5" />
                                                            </button>
                                                            <button 
                                                                onClick={() => onOpenTransferModal(family)} 
                                                                className="p-2 text-cyan-400 hover:bg-cyan-950/80 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed" 
                                                                title="Transfer Family"
                                                                disabled={!family.currentBial}
                                                            >
                                                                <TransferIcon className="w-5 h-5" />
                                                            </button>
                                                            <button 
                                                                onClick={() => handleUnassignFamily(family.id, family.name)} 
                                                                className="p-2 text-rose-400 hover:bg-rose-950/80 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed" 
                                                                title="Unassign Family from Bial"
                                                                disabled={!family.currentBial}
                                                            >
                                                                <UnassignIcon className="w-5 h-5" />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </>}
            {contactFamily && (
                <FamilyContactModal
                    family={contactFamily}
                    onClose={() => setContactFamily(null)}
                    onSavePhone={handleSavePhoneFromModal}
                    onViewFamilyReport={(f) => handleViewFamilyReport(f.id, f.name)}
                />
            )}
        </div>
    );
};