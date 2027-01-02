


import React, { useState } from 'react';
import { normalizePhoneInput } from '../utils/phone.ts';

interface AddFamilyFormProps {
  onAddFamily: (name: string, phone?: string | null) => void;
  isDisabled: boolean; // New prop
}

export const AddFamilyForm: React.FC<AddFamilyFormProps> = ({ onAddFamily, isDisabled }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDisabled) return; // Prevent submission if disabled
    onAddFamily(name, normalizePhoneInput(phone));
    setName('');
    setPhone('');
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
      <label htmlFor="familyName" className="sr-only">
        Hming
      </label>
      <input
        id="familyName"
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Hming"
        className="flex-grow w-full px-4 py-3 bg-[#0a182e] text-white placeholder-slate-400 border border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-shadow disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed"
        required
        disabled={isDisabled} // Disable input
      />
      <label htmlFor="familyPhone" className="sr-only">
        Phone Number
      </label>
      <input
        id="familyPhone"
        type="tel"
        inputMode="tel"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="Phone Number (Optional)"
        className="w-full sm:w-48 px-4 py-3 bg-[#0a182e] text-white placeholder-slate-400 border border-slate-700 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-shadow disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed"
        disabled={isDisabled}
      />
      <button
        type="submit"
        className="bg-amber-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-amber-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#040b18] focus:ring-amber-500 transition-all duration-200 ease-in-out transform hover:scale-105 shadow-md disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed disabled:scale-100 whitespace-nowrap"
        disabled={isDisabled} // Disable button
      >
        Add Hming
      </button>
    </form>
  );
};