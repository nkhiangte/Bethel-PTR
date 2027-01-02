import React, { useState, useEffect } from 'react';
import {
  formatPhoneDisplay,
  getCallablePhoneUrl,
  getWhatsAppUrl,
  normalizePhoneInput,
} from '../utils/phone.ts';

export interface ContactModalFamily {
  id: string;
  name: string;
  ipSerialNo?: number | null;
  phone?: string | null;
}

interface FamilyContactModalProps {
  family: ContactModalFamily;
  onClose: () => void;
  onSavePhone?: (familyId: string, phone: string | null) => Promise<void> | void;
  onViewFamilyReport?: (family: { id: string; name: string }) => void;
  isEditable?: boolean;
}

const PhoneIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.07 21 3 13.93 3 5a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
  </svg>
);

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0012.04 2zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.264 8.264 0 01-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.183 8.183 0 012.41 5.83c0 4.54-3.7 8.23-8.23 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43-.14-.01-.31-.01-.48-.01-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07s.89 2.4 1.01 2.57c.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.29z" />
  </svg>
);

const ReportIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zM16 18H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" />
  </svg>
);

const EditIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
  </svg>
);

export const FamilyContactModal: React.FC<FamilyContactModalProps> = ({
  family,
  onClose,
  onSavePhone,
  onViewFamilyReport,
  isEditable = true,
}) => {
  const [currentPhone, setCurrentPhone] = useState<string | null>(family.phone ?? null);
  const [isEditingPhone, setIsEditingPhone] = useState(!family.phone && isEditable && Boolean(onSavePhone));
  const [phoneInput, setPhoneInput] = useState(family.phone ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const nextPhone = family.phone ?? null;
    setCurrentPhone(nextPhone);
    setPhoneInput(nextPhone ?? '');
    setIsEditingPhone(!nextPhone && isEditable && Boolean(onSavePhone));
    setError(null);
  }, [family.id, family.phone, isEditable, onSavePhone]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSavePhone || !isEditable) return;

    const trimmed = phoneInput.trim();
    const normalized = trimmed === '' ? null : normalizePhoneInput(trimmed);
    if (trimmed !== '' && !normalized) {
      setError('Please enter a valid phone number.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSavePhone(family.id, normalized);
      setCurrentPhone(normalized);
      setPhoneInput(normalized ?? '');
      setIsEditingPhone(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to save phone number.');
    } finally {
      setIsSaving(false);
    }
  };

  const callableUrl = currentPhone ? getCallablePhoneUrl(currentPhone) : '';
  const whatsAppUrl = currentPhone ? getWhatsAppUrl(currentPhone) : '';

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex justify-center items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="family-contact-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[#0a1628] border border-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="min-w-0">
            <h2 id="family-contact-modal-title" className="text-xl font-bold text-white truncate">
              {family.name}
            </h2>
            {family.ipSerialNo !== null && family.ipSerialNo !== undefined && (
              <p className="text-sm text-slate-400 tabular-nums mt-0.5">S/N: {family.ipSerialNo}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-1 shrink-0"
            aria-label="Close modal"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {currentPhone && !isEditingPhone && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0e1f38] border border-slate-700/80">
              <div className="flex items-center gap-3 min-w-0">
                <PhoneIcon className="w-5 h-5 text-sky-400 shrink-0" />
                <span className="text-lg font-semibold text-white tracking-wide tabular-nums truncate">
                  {formatPhoneDisplay(currentPhone)}
                </span>
              </div>
              {isEditable && onSavePhone && (
                <button
                  type="button"
                  onClick={() => {
                    setPhoneInput(currentPhone);
                    setError(null);
                    setIsEditingPhone(true);
                  }}
                  className="p-1.5 text-amber-400 hover:bg-amber-950/70 rounded-lg transition-colors shrink-0"
                  title="Edit phone number"
                  aria-label="Edit phone number"
                >
                  <EditIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <a
                href={callableUrl}
                className="flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 text-white font-semibold py-3 px-4 rounded-xl transition-colors shadow-md"
              >
                <PhoneIcon className="w-5 h-5" />
                <span>Call</span>
              </a>
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-3 px-4 rounded-xl transition-colors shadow-md"
              >
                <WhatsAppIcon className="w-5 h-5" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        )}

        {(!currentPhone && !isEditingPhone) && (
          <div className="p-4 rounded-xl bg-[#0e1f38] border border-slate-700/80 text-center text-slate-300 text-sm">
            No phone number saved for this family yet.
          </div>
        )}

        {isEditingPhone && isEditable && onSavePhone && (
          <form onSubmit={handleSave} className="space-y-3">
            {!currentPhone && (
              <p className="text-sm text-slate-300">
                No phone number saved yet. Add one below to enable Call and WhatsApp.
              </p>
            )}
            <div>
              <label htmlFor="family-contact-phone-input" className="block text-sm font-medium text-slate-200 mb-1.5">
                Phone Number
              </label>
              <input
                id="family-contact-phone-input"
                type="tel"
                inputMode="tel"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. 9876543210 or +919876543210"
                className="w-full px-4 py-2.5 bg-[#0e1f38] text-white placeholder-slate-400 border border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                autoFocus
              />
            </div>
            {error && (
              <p className="text-sm text-red-300 bg-red-950/70 border border-red-800 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              {currentPhone && (
                <button
                  type="button"
                  onClick={() => {
                    setPhoneInput(currentPhone);
                    setError(null);
                    setIsEditingPhone(false);
                  }}
                  disabled={isSaving}
                  className="px-4 py-2 text-sm font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save Number'}
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
          {onViewFamilyReport ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewFamilyReport({ id: family.id, name: family.name });
              }}
              className="flex items-center gap-2 text-sm font-semibold text-slate-200 hover:text-amber-400 transition-colors"
            >
              <ReportIcon className="w-4 h-4" />
              <span>View Yearly Report</span>
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
