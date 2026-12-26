
import React, { useState, useEffect } from 'react';
import type { Family } from '../types.ts'; // Changed from FamilyWithTithe

interface TransferFamilyModalProps {
    family: Family; // Changed type to Family
    upaBials: string[];
    // Removed currentBial prop, as it can be accessed from family.currentBial
    onClose: () => void;
    onTransfer: (familyId: string, destinationBial: string) => void;
    isYearLocked: boolean; // New prop, will control if transfer is allowed
}

export const TransferFamilyModal: React.FC<TransferFamilyModalProps> = ({ family, upaBials, onClose, onTransfer, isYearLocked }) => {
    const [destinationBial, setDestinationBial] = useState('');

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isYearLocked) return; // Prevent submission if locked
        if (destinationBial) {
            onTransfer(family.id, destinationBial);
        }
    };
    
    // Filter out the family's current bial from the destination options
    const availableBials = upaBials.filter(b => b !== family.currentBial);

    return (
        <div 
            className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex justify-center items-center"
            aria-modal="true"
            role="dialog"
            onClick={onClose}
        >
            <div 
                className="bg-[#0a1628] border border-slate-800 rounded-2xl shadow-2xl w-full max-w-md m-4 p-8 transform transition-all text-white"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex justify-between items-start mb-4">
                    <div>
                        <h2 className="text-2xl font-bold text-white">Transfer Family</h2>
                        <p className="text-amber-400 font-semibold">{family.name}</p>
                        {isYearLocked && (
                            <p className="mt-2 text-sm text-amber-300">
                                <span className="font-semibold">Note:</span> This action is disabled because the current year's data entry is locked.
                            </p>
                        )}
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors p-1" aria-label="Close modal">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label htmlFor="currentBial" className="block text-sm font-medium text-slate-200 mb-2">
                            Current Upa Bial
                        </label>
                        <input
                            id="currentBial"
                            type="text"
                            value={family.currentBial || 'Not Assigned'}
                            readOnly
                            className="w-full px-4 py-3 bg-[#0e1f38] border border-slate-700 rounded-lg text-slate-200 disabled:bg-slate-800 disabled:cursor-not-allowed"
                        />
                    </div>
                    <div>
                        <label htmlFor="destinationBial" className="block text-sm font-medium text-slate-200 mb-2">
                            Transfer to Upa Bial
                        </label>
                        <select
                            id="destinationBial"
                            value={destinationBial}
                            onChange={(e) => setDestinationBial(e.target.value)}
                            className="w-full px-4 py-3 bg-[#0e1f38] text-white border border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed"
                            required
                            disabled={isYearLocked} // Disable select if locked
                        >
                            <option value="" disabled>-- Select a destination --</option>
                            {availableBials.map(bial => (
                                <option key={bial} value={bial}>{bial}</option>
                            ))}
                        </select>
                         <p className="mt-2 text-xs text-slate-400">
                            This will update the family's *current* Upa Bial assignment. Their historical contribution records will retain the Upa Bial they belonged to at the time of contribution.
                        </p>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-4 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full sm:w-auto bg-slate-800 text-white border border-slate-700 font-semibold px-6 py-3 rounded-lg hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#0a1628] focus:ring-slate-500 transition-all"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={!destinationBial || isYearLocked} // Disable submit button if locked
                            className="w-full sm:w-auto bg-amber-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-amber-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#0a1628] focus:ring-amber-500 transition-all shadow-md disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed"
                        >
                            Transfer
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};