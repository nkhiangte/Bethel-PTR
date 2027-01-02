export const normalizePhoneInput = (raw: unknown): string | null => {
  if (raw === null || raw === undefined) return null;
  let str = String(raw).trim();
  if (!str) return null;

  // Handle Excel numeric formatting like "9876543210.0"
  if (/^\d+\.0+$/.test(str)) {
    str = str.replace(/\.0+$/, '');
  }

  const hasPlus = str.startsWith('+');
  const digits = str.replace(/\D/g, '');
  if (digits.length < 5) return null;

  return hasPlus ? `+${digits}` : digits;
};

export const getCallablePhoneUrl = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (phone.trim().startsWith('+')) {
    return `tel:+${digits}`;
  }
  if (digits.length === 10) {
    return `tel:+91${digits}`;
  }
  return `tel:${digits}`;
};

export const getWhatsAppUrl = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  const waNumber = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${waNumber}`;
};

export const formatPhoneDisplay = (phone: string): string => {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return trimmed;
};
