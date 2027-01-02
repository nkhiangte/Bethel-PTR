
import React, { useState, useRef, useEffect } from 'react';
import type { FamilyWithTithe, TitheCategory } from '../types.ts';
import { formatPhoneDisplay, normalizePhoneInput } from '../utils/phone.ts';

interface TitheRowProps {
  family: FamilyWithTithe;
  isSelected: boolean; 
  onToggleSelect: () => void; 
  onTitheChange: (familyId: string, category: TitheCategory, value: number) => void;
  onRemoveFamily: (familyId: string, year: number) => void; 
  onUnassignFamily: (familyId: string) => void; // New prop
  onUpdateFamilyName: (familyId: string, newName: string) => void;
  onUpdateIpSerialNo: (familyId: string, newSerial: number | null) => void;
  onUpdatePhone: (familyId: string, newPhone: string | null) => void;
  onOpenTitheModal: (family: FamilyWithTithe) => void;
  onOpenTransferModal: (family: FamilyWithTithe) => void;
  onOpenContactModal: (family: FamilyWithTithe) => void;
  onClearTithe: (familyId: string) => void;
  onViewFamilyReport: (family: {id: string, name: string}) => void;
  formatCurrency: (value: number) => string;
  currentYear: number; 
  selectedYear: number; 
  isDataEntryLocked: boolean; 
}

// Icons
const TrashIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
    </svg>
);

const UserMinusIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
       <path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm6 11h-8v-2h8v2zm-6-5c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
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

const ResetIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8c-.45-.83-.7-1.79-.7-2.8 0-3.31 2.69-6 6-6zm6.76 1.74L17.3 9.2c.44 .84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26z"/>
    </svg>
);

const ReportIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zM16 18H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/>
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


const PhoneSmallIcon: React.FC<{className?: string}> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.07 21 3 13.93 3 5a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z"/>
    </svg>
);

export const TitheRow: React.FC<TitheRowProps> = ({ 
    family,
    isSelected, 
    onToggleSelect, 
    onTitheChange, 
    onRemoveFamily, 
    onUnassignFamily, // Use new prop
    onUpdateFamilyName,
    onUpdateIpSerialNo,
    onUpdatePhone,
    onOpenTitheModal,
    onOpenTransferModal,
    onOpenContactModal,
    onClearTithe,
    onViewFamilyReport,
    formatCurrency,
    currentYear, 
    selectedYear, 
    isDataEntryLocked 
}) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editedName, setEditedName] = useState(family.name);
    const [editedSerial, setEditedSerial] = useState(family.ipSerialNo?.toString() ?? '');
    const [editedPhone, setEditedPhone] = useState(family.phone ?? '');

    const nameInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isEditing) {
            nameInputRef.current?.focus();
            nameInputRef.current?.select();
        }
    }, [isEditing]);

    useEffect(() => {
        if (!isEditing) {
            setEditedName(family.name);
            setEditedSerial(family.ipSerialNo?.toString() ?? '');
            setEditedPhone(family.phone ?? '');
        }
    }, [family.name, family.ipSerialNo, family.phone, isEditing]);

    const handleEditClick = () => {
        if (isDataEntryLocked) return;
        setEditedName(family.name);
        setEditedSerial(family.ipSerialNo?.toString() ?? '');
        setEditedPhone(family.phone ?? '');
        setIsEditing(true);
    };
    
    const handleCancelClick = () => {
        setIsEditing(false);
        setEditedName(family.name);
        setEditedSerial(family.ipSerialNo?.toString() ?? '');
        setEditedPhone(family.phone ?? '');
    };
    
    const handleSaveClick = () => {
        if (isDataEntryLocked) return; 

        const newName = editedName.trim();
        const newSerial = editedSerial.trim() === '' ? null : parseInt(editedSerial, 10);
        const trimmedPhone = editedPhone.trim();
        const newPhone = trimmedPhone === '' ? null : normalizePhoneInput(trimmedPhone);
        
        if (newName === '') {
            alert('Chhungkua hming a ruak thei lo.');
            nameInputRef.current?.focus();
            return;
        }

        if (isNaN(newSerial as number) && newSerial !== null) {
            alert('Serial number must be a valid number.');
            return;
        }

        if (trimmedPhone !== '' && !newPhone) {
            alert('Please enter a valid phone number.');
            return;
        }
        
        if (newName !== family.name) {
            onUpdateFamilyName(family.id, newName);
        }
        if (newSerial !== family.ipSerialNo) {
            onUpdateIpSerialNo(family.id, newSerial);
        }
        if (newPhone !== (family.phone ?? null)) {
            onUpdatePhone(family.id, newPhone);
        }
        setIsEditing(false);
    };
    
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            handleSaveClick();
        } else if (e.key === 'Escape') {
            handleCancelClick();
        }
    };
    
    const handleDeleteClick = () => {
        if (isDataEntryLocked) return;

        if (window.confirm(`I chiang chiah em, he chhungkua "${family.name}" te kum ${selectedYear} atan a thawhlawm data zawng zawng i paih (delete) dawn a ni. Hei hian kum dang a khawih pawi lo ang.`)) {
            onRemoveFamily(family.id, selectedYear); 
        }
    };

    const handleUnassignClick = () => {
        if (isDataEntryLocked) return;

        if (window.confirm(`I chiang chiah em, chhungkua "${family.name}" hi Upa Bial atanga hmet chhuak (unassign) i duh takzet em? Hei hian an thawhlawm chhunluh tawhte a rawn paih tel dawn lo, mahse Upa Bial dangah sawn an nih hma chu a lang tawh lo ang.`)) {
            onUnassignFamily(family.id);
        }
    };
    
    const handleClearTitheClick = () => {
        if (isDataEntryLocked) return; 
         if (window.confirm(`Are you sure you want to reset all tithe contributions for "${family.name}" for this month to zero?`)) {
            onClearTithe(family.id);
        }
    };

    const familyTotal = family.tithe.pathianRam + family.tithe.ramthar + family.tithe.tualchhung;

    return (
        <tr className={`group hover:bg-[#102442] transition-colors duration-150 ${isSelected ? 'bg-amber-950/50' : ''}`}>
            {/* Checkbox */}
            <td className="px-2 py-2 w-8 text-center no-print">
                <input 
                    type="checkbox" 
                    checked={isSelected}
                    onChange={onToggleSelect}
                    className="h-4 w-4 text-amber-500 focus:ring-amber-500 border-slate-600 bg-slate-900 rounded"
                    disabled={isDataEntryLocked}
                />
            </td>
            {/* IP Serial No. */}
            <td className="px-2 py-2 sm:px-3 text-sm text-slate-300 whitespace-nowrap tabular-nums">
                {isEditing ? (
                     <input
                        type="text" 
                        value={editedSerial}
                        onChange={(e) => setEditedSerial(e.target.value.replace(/[^0-9]/g, ''))} 
                        onKeyDown={handleKeyDown}
                        placeholder="N/A"
                        className="w-20 bg-[#0d1d35] text-white border border-amber-500 rounded-md px-2 py-1 focus:ring-2 focus:ring-amber-500 outline-none"
                        disabled={isDataEntryLocked} 
                    />
                ) : (
                    family.ipSerialNo ?? <span className="text-slate-500 italic">N/A</span>
                )}
            </td>
            {/* Family Name */}
            <td className="px-2 py-2 sm:px-3 text-base font-medium text-white max-w-[14rem] sm:max-w-xs">
                {isEditing ? (
                    <div className="flex flex-col gap-1.5">
                        <input 
                            ref={nameInputRef}
                            type="text"
                            value={editedName}
                            onChange={(e) => setEditedName(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Family name"
                            className="w-full bg-[#0d1d35] text-white border border-amber-500 rounded-md px-2 py-1 focus:ring-2 focus:ring-amber-500 outline-none text-sm"
                            disabled={isDataEntryLocked} 
                        />
                        <input
                            type="tel"
                            inputMode="tel"
                            value={editedPhone}
                            onChange={(e) => setEditedPhone(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Phone number"
                            className="w-full bg-[#0d1d35] text-white placeholder-slate-400 border border-slate-600 rounded-md px-2 py-1 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-xs"
                            disabled={isDataEntryLocked}
                        />
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => onOpenContactModal(family)}
                        className="group/link flex flex-col w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
                        title={
                            family.phone
                                ? `Call or WhatsApp ${family.name} (${formatPhoneDisplay(family.phone)})`
                                : `Add phone number or view options for ${family.name}`
                        }
                    >
                        <span className="inline-flex items-center gap-1.5 max-w-full">
                            <span className="truncate font-medium text-white group-hover/link:text-amber-400 group-hover/link:underline">
                                {family.name}
                            </span>
                            {family.phone && (
                                <PhoneSmallIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0 no-print" />
                            )}
                        </span>
                        {family.phone && (
                            <span className="text-xs text-slate-400 group-hover/link:text-slate-300 tabular-nums truncate no-print">
                                {formatPhoneDisplay(family.phone)}
                            </span>
                        )}
                    </button>
                )}
            </td>
            {/* Tithe Amounts */}
            <td 
                className={`px-2 py-2 sm:px-3 text-right text-sm text-slate-200 tabular-nums ${isDataEntryLocked ? '' : 'cursor-pointer'}`} 
                onClick={() => !isDataEntryLocked && onOpenTitheModal(family)} 
                role="button" 
                tabIndex={isDataEntryLocked ? -1 : 0}
                aria-disabled={isDataEntryLocked}
            >
                {formatCurrency(family.tithe.pathianRam)}
            </td>
            <td 
                className={`px-2 py-2 sm:px-3 text-right text-sm text-slate-200 tabular-nums ${isDataEntryLocked ? '' : 'cursor-pointer'}`} 
                onClick={() => !isDataEntryLocked && onOpenTitheModal(family)} 
                role="button" 
                tabIndex={isDataEntryLocked ? -1 : 0}
                aria-disabled={isDataEntryLocked}
            >
                {formatCurrency(family.tithe.ramthar)}
            </td>
            <td 
                className={`px-2 py-2 sm:px-3 text-right text-sm text-slate-200 tabular-nums ${isDataEntryLocked ? '' : 'cursor-pointer'}`} 
                onClick={() => !isDataEntryLocked && onOpenTitheModal(family)} 
                role="button" 
                tabIndex={isDataEntryLocked ? -1 : 0}
                aria-disabled={isDataEntryLocked}
            >
                {formatCurrency(family.tithe.tualchhung)}
            </td>
            {/* Total */}
            <td 
                className={`px-2 py-2 sm:px-3 text-right text-sm font-bold text-white tabular-nums ${isDataEntryLocked ? '' : 'cursor-pointer'}`} 
                onClick={() => !isDataEntryLocked && onOpenTitheModal(family)} 
                role="button" 
                tabIndex={isDataEntryLocked ? -1 : 0}
                aria-disabled={isDataEntryLocked}
            >
                {formatCurrency(familyTotal)}
            </td>
            {/* Actions */}
            <td className="px-2 py-2 sm:px-3 text-center no-print">
                <div className="flex items-center justify-center gap-1 sm:gap-2">
                    {isEditing ? (
                        <>
                            <button onClick={handleSaveClick} className="p-2 text-emerald-400 hover:bg-emerald-950 rounded-full transition-colors" title="Save Changes" aria-label="Save family changes" disabled={isDataEntryLocked}>
                                <SaveIcon className="w-5 h-5" />
                            </button>
                            <button onClick={handleCancelClick} className="p-2 text-red-400 hover:bg-red-950 rounded-full transition-colors" title="Cancel Edit" aria-label="Cancel editing family" disabled={isDataEntryLocked}>
                                <CancelIcon className="w-5 h-5" />
                            </button>
                        </>
                    ) : (
                        <>
                             <button onClick={() => onOpenTransferModal(family)} className="p-2 text-cyan-400 hover:bg-cyan-950 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Transfer Family" aria-label={`Transfer family ${family.name}`} disabled={isDataEntryLocked}>
                                <TransferIcon className="w-5 h-5" />
                            </button>
                             <button onClick={() => onViewFamilyReport({ id: family.id, name: family.name })} className="p-2 text-slate-200 hover:bg-slate-800 rounded-full transition-colors" title="View Yearly Report" aria-label={`View yearly report for ${family.name}`}>
                                <ReportIcon className="w-5 h-5" />
                            </button>
                             <button onClick={handleClearTitheClick} className="p-2 text-sky-400 hover:bg-sky-950 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Reset Tithes to Zero" aria-label={`Reset tithes for ${family.name}`} disabled={isDataEntryLocked}>
                                <ResetIcon className="w-5 h-5" />
                            </button>
                            <button onClick={handleEditClick} className="p-2 text-amber-400 hover:bg-amber-950 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Edit Family Info" aria-label={`Edit info for ${family.name}`} disabled={isDataEntryLocked}>
                                <EditIcon className="w-5 h-5" />
                            </button>
                            {/* UNASSIGN BUTTON */}
                            <button onClick={handleUnassignClick} className="p-2 text-orange-400 hover:bg-orange-950 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Unassign from Active List" aria-label={`Unassign family ${family.name} from bial`} disabled={isDataEntryLocked}>
                                <UserMinusIcon className="w-5 h-5" />
                            </button>
                            {/* DELETE BUTTON */}
                            <button onClick={handleDeleteClick} className="p-2 text-red-400 hover:bg-red-950 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Delete Contribution Records for this Year" aria-label={`Delete family ${family.name} logs`} disabled={isDataEntryLocked}>
                                <TrashIcon className="w-5 h-5" />
                            </button>
                        </>
                    )}
                </div>
            </td>
        </tr>
    );
};
