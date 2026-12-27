export const normalizeFamilyName = (name: string): string =>
    name.trim().replace(/\s+/g, ' ').toLowerCase();

export const compareFamiliesAlphabetically = (a: { name: string }, b: { name: string }): number =>
    a.name.trim().localeCompare(b.name.trim(), undefined, { sensitivity: 'base' });

export const compareFamiliesBySerialNo = (
    a: { ipSerialNo?: number | null; name: string },
    b: { ipSerialNo?: number | null; name: string }
): number => {
    const serialA = a.ipSerialNo ?? Infinity;
    const serialB = b.ipSerialNo ?? Infinity;
    if (serialA !== serialB) return serialA - serialB;
    return compareFamiliesAlphabetically(a, b);
};

const CONTROL_OR_REPLACEMENT_REGEX = /[\u0000-\u001F\u007F-\u009F\uFFFD]/;
const GARBLED_SYMBOLS_REGEX = /[%$^=*+{}[\]|\\<>~`;×÷£¥§¶µ±°¿¡¬¦¹²³¤↑↓←→•]/;
const MOJIBAKE_LATIN_REGEX = /[ÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßãäåæçèéëìíïðñòóõöøùúüýþÿ]/;
const LETTER_REGEX = /[A-Za-zâêîôûÂÊÎÔÛṭṬțȚ]/;

export const isGarbledFamilyName = (name: string): boolean => {
    const trimmed = (name || '').trim();
    if (!trimmed) return true;

    if (CONTROL_OR_REPLACEMENT_REGEX.test(trimmed)) return true;
    if (GARBLED_SYMBOLS_REGEX.test(trimmed)) return true;

    // Must contain at least two letters and start with a letter, digit, or '('
    const letters = trimmed.match(/[A-Za-zâêîôûÂÊÎÔÛṭṬțȚ]/g) || [];
    if (letters.length < 2) return true;
    if (!/^[A-Za-zâêîôûÂÊÎÔÛṭṬțȚ0-9(]/.test(trimmed)) return true;

    // Catch UTF-8-decoded-as-Latin1 mojibake (Mizo names use â, ê, î, ô, û, ṭ, ț)
    const mojibakeMatches = trimmed.match(new RegExp(MOJIBAKE_LATIN_REGEX.source, 'g')) || [];
    if (mojibakeMatches.length >= 2) return true;
    if (/[ÃÄÅÆÑØÞßÙÈÌÐÒÕÜÝ¤]/.test(trimmed)) return true;

    // Reject strings dominated by non-letter noise
    if (!LETTER_REGEX.test(trimmed)) return true;
    const readableCount = (trimmed.match(/[A-Za-zâêîôûÂÊÎÔÛṭṬțȚ\s.]/g) || []).length;
    if (trimmed.length >= 6 && readableCount / trimmed.length < 0.6) {
        return true;
    }

    return false;
};

export interface SortableFamilyLike {
    id: string;
    name: string;
    ipSerialNo?: number | null;
    currentBial?: string | null;
}

/**
 * Sorts family records alphabetically while:
 * 1. Keeping one clean primary record per name in the main A-Z list (preferring the record with data inside).
 * 2. Moving garbled names and extra duplicate records to the bottom.
 * 3. Ordering bottom entries with data above bottom entries with no data.
 */
export const sortFamiliesWithPriority = <T extends SortableFamilyLike>(
    items: T[],
    getDataAmount: (item: T) => number
): T[] => {
    const cleanGroups = new Map<string, T[]>();
    const garbledItems: T[] = [];

    for (const item of items) {
        if (isGarbledFamilyName(item.name)) {
            garbledItems.push(item);
            continue;
        }
        const key = normalizeFamilyName(item.name);
        const group = cleanGroups.get(key);
        if (group) {
            group.push(item);
        } else {
            cleanGroups.set(key, [item]);
        }
    }

    const compareWithinDuplicateGroup = (a: T, b: T): number => {
        const aAmt = getDataAmount(a);
        const bAmt = getDataAmount(b);
        const aHasData = aAmt > 0 ? 1 : 0;
        const bHasData = bAmt > 0 ? 1 : 0;
        if (aHasData !== bHasData) return bHasData - aHasData;
        if (aAmt !== bAmt) return bAmt - aAmt;

        const aHasSerial = a.ipSerialNo != null ? 1 : 0;
        const bHasSerial = b.ipSerialNo != null ? 1 : 0;
        if (aHasSerial !== bHasSerial) return bHasSerial - aHasSerial;

        const aHasBial = a.currentBial ? 1 : 0;
        const bHasBial = b.currentBial ? 1 : 0;
        if (aHasBial !== bHasBial) return bHasBial - aHasBial;

        return a.id.localeCompare(b.id);
    };

    const mainList: T[] = [];
    const extraDuplicatesWithData: T[] = [];
    const extraDuplicatesNoData: T[] = [];

    for (const group of cleanGroups.values()) {
        if (group.length === 1) {
            mainList.push(group[0]);
            continue;
        }

        const sortedGroup = [...group].sort(compareWithinDuplicateGroup);
        mainList.push(sortedGroup[0]);

        for (let i = 1; i < sortedGroup.length; i++) {
            const dup = sortedGroup[i];
            if (getDataAmount(dup) > 0) {
                extraDuplicatesWithData.push(dup);
            } else {
                extraDuplicatesNoData.push(dup);
            }
        }
    }

    const garbledWithData: T[] = [];
    const garbledNoData: T[] = [];
    for (const item of garbledItems) {
        if (getDataAmount(item) > 0) {
            garbledWithData.push(item);
        } else {
            garbledNoData.push(item);
        }
    }

    mainList.sort(compareFamiliesAlphabetically);
    extraDuplicatesWithData.sort(compareFamiliesAlphabetically);
    garbledWithData.sort(compareFamiliesAlphabetically);
    extraDuplicatesNoData.sort(compareFamiliesAlphabetically);
    garbledNoData.sort(compareFamiliesAlphabetically);

    return [
        ...mainList,
        ...extraDuplicatesWithData,
        ...garbledWithData,
        ...extraDuplicatesNoData,
        ...garbledNoData,
    ];
};
