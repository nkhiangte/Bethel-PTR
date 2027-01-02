
// Fix: import firebase compat for types and serverTimestamp
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import { db } from './firebase.ts';
import type { Family, Tithe, TitheCategory, AggregateReportData, FamilyYearlyTitheData, YearlyFamilyTotal, FamilyWithTithe, UserDoc, BialInfo, ArchiveStatus, MonthlyBialStats, UpaBialAnalyticsSummary, DashboardAnalyticsData, TopFamilyContribution } from './types.ts';
import { normalizeFamilyName, sortFamiliesWithPriority, compareFamiliesBySerialNo } from './utils/familySort.ts';
import { normalizePhoneInput } from './utils/phone.ts';

// Fix: Use firebase.User for FirebaseUser type
type FirebaseUser = firebase.User;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

// --- SETTINGS / UPA BIAL MANAGEMENT ---

const SEED_UPA_BIALS = [
  "Upa Bial 1", "Upa Bial 2", "Upa Bial 3", "Upa Bial 4", "Upa Bial 5",
  "Upa Bial 6", "Upa Bial 7", "Upa Bial 8", "Upa Bial 9", "Upa Bial 10",
  "Upa Bial 11", "Upa Bial 12", "Upa Bial 13"
];

export const fetchUpaBials = async (year: number): Promise<string[]> => {
    const yearDocRef = db.collection('settings').doc(String(year));
    const doc = await yearDocRef.get();
    
    if (doc.exists && doc.data()?.list) {
        const bials = doc.data()!.list || [];
        return bials.sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    }

    const snapshot = await db.collection('settings').get();

    let bialsToSeed: string[];
    if (snapshot.empty) {
        bialsToSeed = SEED_UPA_BIALS;
    } else {
        let latestYear = 0;
        let latestList: string[] = [];
        snapshot.forEach(doc => {
            const docYear = parseInt(doc.id, 10);
            if (!isNaN(docYear) && docYear > latestYear) {
                latestYear = docYear;
                latestList = doc.data().list || [];
            }
        });

        if (latestList.length > 0) {
             bialsToSeed = latestList;
        } else {
            bialsToSeed = SEED_UPA_BIALS;
        }
    }
    
    try {
        await yearDocRef.set({ list: bialsToSeed });
    } catch (err) {
        console.warn(`Could not persist Upa Bials seed for ${year}:`, err);
    }
    return [...bialsToSeed].sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
};

export const updateUpaBialsList = async (year: number, newList: string[]): Promise<void> => {
    const yearDocRef = db.collection('settings').doc(String(year));
    await yearDocRef.set({ list: newList });
};

export const isBialInUse = async (year: number, bialName: string): Promise<boolean> => {
    const logsQuery = db.collection('titheLogs')
                        .where('year', '==', year)
                        .where('upaBial', '==', bialName)
                        .limit(1);
    const snapshot = await logsQuery.get();
    return !snapshot.empty;
};

export const fetchArchiveStatus = async (year: number): Promise<boolean> => {
    const docRef = db.collection('settings').doc(String(year)).collection('archive').doc('current');
    const docSnap = await docRef.get();
    return docSnap.exists && (docSnap.data() as ArchiveStatus).isArchived === true;
};

export const updateArchiveStatus = async (year: number, isArchived: boolean): Promise<void> => {
    const docRef = db.collection('settings').doc(String(year)).collection('archive').doc('current');
    await docRef.set({ isArchived: isArchived }, { merge: true });
};

export const fetchLockedMonths = async (year: number): Promise<string[]> => {
    const docRef = db.collection('settings').doc(String(year)).collection('archive').doc('months');
    const docSnap = await docRef.get();
    if (!docSnap.exists) return [];
    const data = docSnap.data();
    return Array.isArray(data?.lockedMonths) ? (data.lockedMonths as string[]) : [];
};

export const setMonthLockStatus = async (year: number, month: string, shouldLock: boolean): Promise<string[]> => {
    const docRef = db.collection('settings').doc(String(year)).collection('archive').doc('months');
    await docRef.set(
        {
            lockedMonths: shouldLock
                ? firebase.firestore.FieldValue.arrayUnion(month)
                : firebase.firestore.FieldValue.arrayRemove(month),
            lastUpdated: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
    );
    return fetchLockedMonths(year);
};


// --- USER MANAGEMENT API ---

export const createUserDocument = async (user: FirebaseUser, additionalData?: { displayName: string, assignedBial: string | null }): Promise<void> => {
    const userRef = db.collection('users').doc(user.uid);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
        const isAdmin = user.email === 'nkhiangte@gmail.com';
        await userRef.set({
            uid: user.uid,
            email: user.email,
            displayName: additionalData?.displayName || user.displayName || user.email?.split('@')[0],
            isAdmin: isAdmin,
            assignedBial: isAdmin ? null : (additionalData?.assignedBial || null),
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        });
    }
};

export const fetchAllUsers = async (): Promise<UserDoc[]> => {
    const usersQuery = db.collection('users').orderBy('email');
    const snapshot = await usersQuery.get();
    return snapshot.docs.map(d => d.data() as UserDoc);
};

export const updateUserRoles = async (uid: string, roles: { isAdmin: boolean; assignedBial: string | null }): Promise<void> => {
    const userRef = db.collection('users').doc(uid);
    await userRef.update({
        isAdmin: roles.isAdmin,
        assignedBial: roles.assignedBial,
    });
};

export const fetchUserDocument = async (uid: string): Promise<UserDoc | null> => {
    const userRef = db.collection('users').doc(uid);
    const docSnap = await userRef.get();
    if (docSnap.exists) {
        return docSnap.data() as UserDoc;
    }
    return null;
};

export const deleteUserDocument = async (uid: string): Promise<void> => {
    await db.collection('users').doc(uid).delete();
};


// --- TITHE & FAMILY API ---

const getTitheLogRef = (year: number, month: string, familyId: string) => {
    const logId = `${year}_${month}_${familyId}`;
    return db.collection('titheLogs').doc(logId);
};

export const fetchFamilies = async (year: number, month: string, upaBial: string): Promise<FamilyWithTithe[]> => {
    const familiesRef = db.collection('families');
    const titheLogsRef = db.collection('titheLogs');
    const currentYear = new Date().getFullYear();

    const familyIdsInBial = new Set<string>();
    const titheDataMap = new Map<string, Tithe>();

    if (year < currentYear) {
        // For past years, reconstruct the Bial's family list strictly from that year's titheLogs
        // so clearing or updating current-year (e.g. 2027) families keeps previous years intact.
        const yearLogsQuery = titheLogsRef
            .where('year', '==', year)
            .where('upaBial', '==', upaBial);
        const yearLogsSnapshot = await yearLogsQuery.get();

        yearLogsSnapshot.forEach(doc => {
            const data = doc.data();
            familyIdsInBial.add(data.familyId);
            if (data.month === month) {
                titheDataMap.set(data.familyId, data.tithe as Tithe);
            }
        });
    } else {
        // 1. Get families based on existing tithe logs for the specific year, month, and upaBial
        const logsQuery = titheLogsRef
            .where('year', '==', year)
            .where('month', '==', month)
            .where('upaBial', '==', upaBial);
        const logsSnapshot = await logsQuery.get();

        logsSnapshot.forEach(doc => {
            const data = doc.data();
            familyIdsInBial.add(data.familyId);
            titheDataMap.set(data.familyId, data.tithe as Tithe);
        });

        // 2. Also include families currently assigned to this upaBial
        const currentBialFamiliesQuery = familiesRef.where('currentBial', '==', upaBial);
        const currentBialFamiliesSnapshot = await currentBialFamiliesQuery.get();
        currentBialFamiliesSnapshot.forEach(doc => {
            const family = { id: doc.id, ...doc.data() } as Family;
            if (!familyIdsInBial.has(family.id)) {
                familyIdsInBial.add(family.id);
            }
        });
    }

    const uniqueFamilyIds = Array.from(familyIdsInBial);

    if (uniqueFamilyIds.length === 0) {
        return [];
    }

    // 3. Fetch full family documents
    const familiesDocs: Family[] = [];
    const chunks: string[][] = [];
    for (let i = 0; i < uniqueFamilyIds.length; i += 10) {
        chunks.push(uniqueFamilyIds.slice(i, i + 10));
    }

    for (const chunk of chunks) {
        const chunkSnapshot = await familiesRef.where(firebase.firestore.FieldPath.documentId(), 'in', chunk).get();
        chunkSnapshot.forEach(doc => {
            familiesDocs.push({ id: doc.id, ...doc.data() } as Family);
        });
    }

    // 4. Combine family data
    const familiesWithTithe: FamilyWithTithe[] = familiesDocs.map(family => {
        const tithe = titheDataMap.get(family.id) || { pathianRam: 0, ramthar: 0, tualchhung: 0 };
        return {
            id: family.id,
            name: family.name,
            ipSerialNo: family.ipSerialNo,
            phone: family.phone ?? null,
            tithe: tithe,
        };
    });

    // Sort by Serial No. for the respective Upa Bial page
    return familiesWithTithe.sort(compareFamiliesBySerialNo);
};

export const fetchFamilyById = async (familyId: string): Promise<Family | null> => {
    const docRef = db.collection('families').doc(familyId);
    const docSnap = await docRef.get();
    if (docSnap.exists) {
        return { id: docSnap.id, ...docSnap.data() } as Family;
    }
    return null;
};


export const addFamily = async (year: number, month: string, upaBial: string, name: string, phone?: string | null): Promise<void> => {
    const cleanedName = name.trim().replace(/\s+/g, ' ');
    const nameKey = normalizeFamilyName(cleanedName);
    const normalizedPhone = normalizePhoneInput(phone);

    // Check existing families in this Bial (case-insensitive & whitespace-normalized)
    const bialSnap = await db.collection('families').where('currentBial', '==', upaBial).get();
    const existingInBial = bialSnap.docs.find(d => normalizeFamilyName(d.data().name || '') === nameKey);
    if (existingInBial) {
        throw new Error(`Family "${cleanedName}" already exists in ${upaBial}.`);
    }

    // Check globally unassigned families to reuse (case-insensitive & whitespace-normalized)
    const unassignedSnap = await db.collection('families').where('currentBial', '==', null).get();
    const existingUnassigned = unassignedSnap.docs.find(d => normalizeFamilyName(d.data().name || '') === nameKey);
    
    if (existingUnassigned) {
         // Reuse existing unassigned family
         const updatePayload: { currentBial: string; phone?: string | null } = { currentBial: upaBial };
         if (normalizedPhone !== null) {
             updatePayload.phone = normalizedPhone;
         }
         await existingUnassigned.ref.update(updatePayload);
         // Create initial log
         const logRef = getTitheLogRef(year, month, existingUnassigned.id);
         await logRef.set({
            year,
            month,
            familyId: existingUnassigned.id,
            upaBial,
            tithe: { pathianRam: 0, ramthar: 0, tualchhung: 0 },
            lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
         });
         return;
    }

    const batch = db.batch();
    const newFamilyRef = db.collection('families').doc();
    
    // 1. Create the family document
    batch.set(newFamilyRef, {
        name: cleanedName,
        currentBial: upaBial,
        ipSerialNo: null,
        phone: normalizedPhone,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    // 2. Create an initial 0-value tithe log for the specific year/month.
    const logRef = getTitheLogRef(year, month, newFamilyRef.id);
    batch.set(logRef, {
        year,
        month,
        familyId: newFamilyRef.id,
        upaBial,
        tithe: { pathianRam: 0, ramthar: 0, tualchhung: 0 },
        lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
    });

    await batch.commit();
};

export const importFamilies = async (
    year: number,
    upaBial: string,
    familiesToImport: { name: string; ipSerialNo: number | null; phone?: string | null }[]
): Promise<{ added: number; skipped: number; reactivated: number; updated: number }> => {
    const batch = db.batch();
    const familiesRef = db.collection('families');
    
    // 1. Group assigned families in this Bial by normalized name
    // (arrays preserve distinct families that share the same name with different S/N)
    const assignedSnap = await familiesRef.where('currentBial', '==', upaBial).get();
    const assignedByName = new Map<string, firebase.firestore.QueryDocumentSnapshot<firebase.firestore.DocumentData>[]>();
    assignedSnap.forEach(doc => {
        const key = normalizeFamilyName(doc.data().name || '');
        const list = assignedByName.get(key) || [];
        list.push(doc);
        assignedByName.set(key, list);
    });

    // 2. Group ALL unassigned families by normalized name to reuse them accurately
    const unassignedSnap = await familiesRef.where('currentBial', '==', null).get();
    const unassignedByName = new Map<string, firebase.firestore.QueryDocumentSnapshot<firebase.firestore.DocumentData>[]>();
    unassignedSnap.forEach(doc => {
        const key = normalizeFamilyName(doc.data().name || '');
        const list = unassignedByName.get(key) || [];
        list.push(doc);
        unassignedByName.set(key, list);
    });
    
    // 3. Deduplicate import list by (normalized name + serial number)
    // so two different families with the exact same name and different S/N are both imported.
    const uniqueFamiliesFromFile = new Map<string, { name: string; ipSerialNo: number | null; phone: string | null }>();
    for (const family of familiesToImport) {
        const cleanedName = family.name.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().replace(/\s+/g, ' ');
        const nameKey = normalizeFamilyName(cleanedName);
        if (!cleanedName) continue;
        const dedupeKey = family.ipSerialNo !== null ? `${nameKey}__sn:${family.ipSerialNo}` : `${nameKey}__nosn`;
        const normalizedPhone = normalizePhoneInput(family.phone);
        if (!uniqueFamiliesFromFile.has(dedupeKey)) {
            uniqueFamiliesFromFile.set(dedupeKey, {
                name: cleanedName,
                ipSerialNo: family.ipSerialNo,
                phone: normalizedPhone,
            });
        } else if (normalizedPhone && !uniqueFamiliesFromFile.get(dedupeKey)!.phone) {
            uniqueFamiliesFromFile.get(dedupeKey)!.phone = normalizedPhone;
        }
    }
    
    let addedCount = 0;
    let skippedCount = 0;
    let reactivatedCount = 0;
    let updatedCount = 0;
    const usedAssignedIds = new Set<string>();

    const entries = Array.from(uniqueFamiliesFromFile.values());

    // Process exact serial-number matches against existing assigned/unassigned docs first
    // so duplicate-name records claim the right document.
    const matchAssignedDoc = (nameKey: string, ipSerialNo: number | null) => {
        const list = assignedByName.get(nameKey);
        if (!list) return undefined;
        const unused = list.filter(d => !usedAssignedIds.has(d.id));
        if (unused.length === 0) return undefined;
        if (ipSerialNo !== null) {
            const exactSerial = unused.find(d => d.data().ipSerialNo === ipSerialNo);
            if (exactSerial) return exactSerial;
            const noSerial = unused.find(d => d.data().ipSerialNo === null || d.data().ipSerialNo === undefined);
            if (noSerial) return noSerial;
            return undefined;
        }
        return unused[0];
    };

    const takeUnassignedDoc = (nameKey: string, ipSerialNo: number | null) => {
        const list = unassignedByName.get(nameKey);
        if (!list || list.length === 0) return undefined;
        let idx = -1;
        if (ipSerialNo !== null) {
            idx = list.findIndex(d => d.data().ipSerialNo === ipSerialNo);
        }
        if (idx === -1) idx = 0;
        const [doc] = list.splice(idx, 1);
        return doc;
    };

    // Pass 1: Match already-assigned families with exact serial numbers first
    const remaining: typeof entries = [];
    for (const family of entries) {
        const nameKey = normalizeFamilyName(family.name);
        const list = assignedByName.get(nameKey);
        const exactMatch = (family.ipSerialNo !== null && list)
            ? list.find(d => !usedAssignedIds.has(d.id) && d.data().ipSerialNo === family.ipSerialNo)
            : undefined;

        if (exactMatch) {
            usedAssignedIds.add(exactMatch.id);
            const existingPhone = normalizePhoneInput(exactMatch.data().phone);
            if (family.phone && family.phone !== existingPhone) {
                batch.update(exactMatch.ref, { phone: family.phone });
                updatedCount++;
            } else {
                skippedCount++;
            }
        } else {
            remaining.push(family);
        }
    }

    // Pass 2: Match remaining assigned (unnumbered/no-serial), reactivate unassigned, or create new
    for (const family of remaining) {
        const nameKey = normalizeFamilyName(family.name);
        const existingDoc = matchAssignedDoc(nameKey, family.ipSerialNo);
        
        if (existingDoc) {
            usedAssignedIds.add(existingDoc.id);
            const existingData = existingDoc.data();
            const existingPhone = normalizePhoneInput(existingData.phone);
            const updatePayload: { phone?: string | null; ipSerialNo?: number | null } = {};
            if (family.phone && family.phone !== existingPhone) {
                updatePayload.phone = family.phone;
            }
            if (family.ipSerialNo !== null && (existingData.ipSerialNo === null || existingData.ipSerialNo === undefined)) {
                updatePayload.ipSerialNo = family.ipSerialNo;
            }
            if (Object.keys(updatePayload).length > 0) {
                batch.update(existingDoc.ref, updatePayload);
                updatedCount++;
            } else {
                skippedCount++;
            }
        } else {
            const unassignedDoc = takeUnassignedDoc(nameKey, family.ipSerialNo);
            if (unassignedDoc) {
                const updatePayload: { currentBial: string; ipSerialNo: number | null; phone?: string | null } = {
                    currentBial: upaBial,
                    ipSerialNo: family.ipSerialNo,
                };
                if (family.phone !== null) {
                    updatePayload.phone = family.phone;
                }
                batch.update(unassignedDoc.ref, updatePayload);
                reactivatedCount++;
            } else {
                const newFamilyRef = familiesRef.doc();
                batch.set(newFamilyRef, {
                    name: family.name,
                    currentBial: upaBial,
                    ipSerialNo: family.ipSerialNo,
                    phone: family.phone,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                });
                addedCount++;
            }
        }
    }

    if (addedCount > 0 || reactivatedCount > 0 || updatedCount > 0) {
        await batch.commit();
    }
    
    return { added: addedCount, skipped: skippedCount, reactivated: reactivatedCount, updated: updatedCount };
};

export const importContributions = async (
    year: number,
    month: string,
    upaBial: string,
    contributionsToImport: { name: string; ipSerialNo: number | null; phone?: string | null; tithe: Tithe }[]
): Promise<{ updated: number; created: number; skipped: number; skippedInfo: { name: string, reason: string }[] }> => {
    const lockedMonths = await fetchLockedMonths(year);
    if (lockedMonths.includes(month)) {
        throw new Error(`${month} ${year} is locked by Admin and cannot be modified.`);
    }

    const batch = db.batch();

    const familiesQuery = db.collection('families').where('currentBial', '==', upaBial);
    const familiesSnapshot = await familiesQuery.get();
    
    const familiesByName = new Map<string, Family>();
    const familiesBySerial = new Map<number, Family>();
    familiesSnapshot.docs.forEach(d => {
        const family = { id: d.id, ...d.data() } as Family;
        familiesByName.set(normalizeFamilyName(family.name), family);
        if (family.ipSerialNo !== null && family.ipSerialNo !== undefined) {
            familiesBySerial.set(family.ipSerialNo, family);
        }
    });

    // Check unassigned families for reuse if not found in current bial
    const unassignedQuery = db.collection('families').where('currentBial', '==', null);
    const unassignedSnap = await unassignedQuery.get();
    const unassignedByName = new Map<string, Family>();
    unassignedSnap.docs.forEach(d => {
         const family = { id: d.id, ...d.data() } as Family;
         unassignedByName.set(normalizeFamilyName(family.name), family);
    });

    let updatedCount = 0;    let createdCount = 0;
    const skippedRecords: { name: string, reason: string }[] = [];
    const processedNames = new Set<string>();

    for (const record of contributionsToImport) {
        const trimmedName = record.name.trim().replace(/\s+/g, ' ');
        const nameKey = normalizeFamilyName(trimmedName);
        const normalizedPhone = normalizePhoneInput(record.phone);
        
        if (!trimmedName || processedNames.has(nameKey)) {
             if (trimmedName && processedNames.has(nameKey)) {
                skippedRecords.push({ name: trimmedName, reason: "Duplicate entry in the import file." });
            }
            continue;
        }
        processedNames.add(nameKey);

        let familyToUpdate: Family | undefined = undefined;

        if (record.ipSerialNo !== null && record.ipSerialNo !== undefined) {
            familyToUpdate = familiesBySerial.get(record.ipSerialNo);
        }
        if (!familyToUpdate) {
            familyToUpdate = familiesByName.get(nameKey);
        }

        if (familyToUpdate) {
            if (normalizedPhone && normalizedPhone !== normalizePhoneInput(familyToUpdate.phone)) {
                batch.update(db.collection('families').doc(familyToUpdate.id), { phone: normalizedPhone });
            }
            const logRef = getTitheLogRef(year, month, familyToUpdate.id);
            batch.set(logRef, {
                year,
                month,
                familyId: familyToUpdate.id,
                upaBial,
                tithe: record.tithe,
                lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            });
            updatedCount++;
        } else {
            // Check if unassigned exists to reuse
            const unassignedFamily = unassignedByName.get(nameKey);
            
            let targetFamilyId: string;
            
            if (unassignedFamily) {
                // Reuse unassigned
                targetFamilyId = unassignedFamily.id;
                const updatePayload: { currentBial: string; ipSerialNo: number | null; phone?: string | null } = {
                    currentBial: upaBial,
                    ipSerialNo: record.ipSerialNo // Update serial if provided
                };
                if (normalizedPhone !== null) {
                    updatePayload.phone = normalizedPhone;
                }
                batch.update(db.collection('families').doc(targetFamilyId), updatePayload);
                // Remove from map to prevent double usage
                unassignedByName.delete(nameKey);
            } else {
                // Create new
                const newFamilyRef = db.collection('families').doc();
                targetFamilyId = newFamilyRef.id;
                batch.set(newFamilyRef, {
                    name: trimmedName,
                    currentBial: upaBial,
                    ipSerialNo: record.ipSerialNo,
                    phone: normalizedPhone,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                });
            }

            const logRef = getTitheLogRef(year, month, targetFamilyId);
            batch.set(logRef, {
                year,
                month,
                familyId: targetFamilyId,
                upaBial,
                tithe: record.tithe,
                lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            });
            createdCount++;
        }
    }

    if (updatedCount > 0 || createdCount > 0) {
        await batch.commit();
    }

    return {
        updated: updatedCount,
        created: createdCount,
        skipped: skippedRecords.length,
        skippedInfo: skippedRecords
    };
};

export const updateTithe = async (year: number, month: string, upaBial: string, familyId: string, categoryOrTithe: TitheCategory | Tithe, value?: number): Promise<void> => {
    const logRef = getTitheLogRef(year, month, familyId);
    
    await db.runTransaction(async (transaction) => {
        const logDoc = await transaction.get(logRef);
        
        if (!logDoc.exists) {
             const newTithe: Tithe = typeof categoryOrTithe === 'object' 
                   ? categoryOrTithe 
                   : { pathianRam: 0, ramthar: 0, tualchhung: 0, [categoryOrTithe]: value! };
            transaction.set(logRef, {
                year,
                month,
                familyId,
                upaBial,
                tithe: newTithe,
                lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            });
        } else {
            const currentData = logDoc.data()!;
            let updatedTithe: Tithe;
            if (typeof categoryOrTithe === 'object') {
                updatedTithe = categoryOrTithe;
            } else {
                updatedTithe = { ...currentData.tithe, [categoryOrTithe]: value! };
            }
             transaction.update(logRef, { 
                tithe: updatedTithe,
                lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            });
        }
    });
};

export const updateFamilyDetails = async (familyId: string, data: { name?: string; ipSerialNo?: number | null; phone?: string | null }): Promise<void> => {
    const familyRef = db.collection('families').doc(familyId);
    await familyRef.update(data);
};

export const removeFamily = async (familyId: string, year: number): Promise<void> => {
    const batch = db.batch();
    const currentYearNum = new Date().getFullYear();
    
    // 1. Delete all tithe logs for this specific year for this family
    const logsQuery = db.collection('titheLogs').where('familyId', '==', familyId).where('year', '==', year);
    const logsSnapshot = await logsQuery.get();
    logsSnapshot.forEach(logDoc => {
        batch.delete(logDoc.ref);
    });

    // 2. IMPORTANT: If this is the current year, also unassign the family from their current Bial 
    // so they disappear from the active data entry list.
    if (year === currentYearNum) {
        batch.update(db.collection('families').doc(familyId), { currentBial: null });
    }

    await batch.commit();
};

export const bulkRemoveFamilies = async (familyIds: string[], year: number): Promise<void> => {
    const currentYearNum = new Date().getFullYear();
    const chunkSize = 10; // Reduced from 50 to 10 to comply with Firestore 'in' query limit
    
    for (let i = 0; i < familyIds.length; i += chunkSize) {
        const chunk = familyIds.slice(i, i + chunkSize);
        const batch = db.batch();
        
        // Fetch all logs for this year for all families in the chunk
        const logsSnapshot = await db.collection('titheLogs')
            .where('year', '==', year)
            .where('familyId', 'in', chunk)
            .get();
            
        logsSnapshot.forEach(doc => {
            batch.delete(doc.ref);
        });
        
        // If current year, also unassign from Bial
        if (year === currentYearNum) {
            chunk.forEach(id => {
                batch.update(db.collection('families').doc(id), { currentBial: null });
            });
        }
        
        await batch.commit();
    }
};

export const removeAllFamiliesFromBial = async (year: number, bialName: string): Promise<void> => {
    const currentYearNum = new Date().getFullYear();
    const batchSizeLimit = 450; // Safety margin

    // 1. Delete Tithe Logs
    const logsQuery = db.collection('titheLogs')
        .where('year', '==', year)
        .where('upaBial', '==', bialName);
    const logsSnap = await logsQuery.get();

    const logBatches = [];
    let currentLogBatch = db.batch();
    let logOpCount = 0;

    logsSnap.forEach(doc => {
        currentLogBatch.delete(doc.ref);
        logOpCount++;
        if (logOpCount >= batchSizeLimit) {
            logBatches.push(currentLogBatch.commit());
            currentLogBatch = db.batch();
            logOpCount = 0;
        }
    });
    if (logOpCount > 0) {
        logBatches.push(currentLogBatch.commit());
    }
    await Promise.all(logBatches);

    // 2. Unassign families if current year
    // This fixes the issue where clearing families didn't actually remove them from the list view
    if (year === currentYearNum) {
        const familiesQuery = db.collection('families').where('currentBial', '==', bialName);
        const familiesSnap = await familiesQuery.get();
        
        const famBatches = [];
        let currentFamBatch = db.batch();
        let famOpCount = 0;

        familiesSnap.forEach(doc => {
            currentFamBatch.update(doc.ref, { currentBial: null });
            famOpCount++;
            if (famOpCount >= batchSizeLimit) {
                famBatches.push(currentFamBatch.commit());
                currentFamBatch = db.batch();
                famOpCount = 0;
            }
        });
        if (famOpCount > 0) {
            famBatches.push(currentFamBatch.commit());
        }
        await Promise.all(famBatches);
    }
};

export const clearYearData = async (year: number): Promise<{ deletedLogs: number; unassignedFamilies: number }> => {
    const currentYearNum = new Date().getFullYear();
    const batchSizeLimit = 450;

    // 1. Delete all tithe logs for the target year
    const logsQuery = db.collection('titheLogs').where('year', '==', year);
    const logsSnap = await logsQuery.get();

    const logBatches: Promise<void>[] = [];
    let currentBatch = db.batch();
    let opCount = 0;

    logsSnap.forEach(doc => {
        currentBatch.delete(doc.ref);
        opCount++;
        if (opCount >= batchSizeLimit) {
            logBatches.push(currentBatch.commit());
            currentBatch = db.batch();
            opCount = 0;
        }
    });
    if (opCount > 0) {
        logBatches.push(currentBatch.commit());
    }
    await Promise.all(logBatches);

    // 2. For the current (or future) year, unassign currentBial on all families so the year starts blank
    // while keeping family documents and previous years' titheLogs intact.
    let unassignedFamilies = 0;
    if (year >= currentYearNum) {
        const familiesSnap = await db.collection('families').get();
        const famBatches: Promise<void>[] = [];
        let famBatch = db.batch();
        let famOpCount = 0;

        familiesSnap.forEach(doc => {
            if (doc.data().currentBial) {
                famBatch.update(doc.ref, { currentBial: null });
                famOpCount++;
                unassignedFamilies++;
                if (famOpCount >= batchSizeLimit) {
                    famBatches.push(famBatch.commit());
                    famBatch = db.batch();
                    famOpCount = 0;
                }
            }
        });
        if (famOpCount > 0) {
            famBatches.push(famBatch.commit());
        }
        await Promise.all(famBatches);
    }

    return {
        deletedLogs: logsSnap.size,
        unassignedFamilies,
    };
};

export const transferFamily = async (familyId: string, destinationUpaBial: string): Promise<void> => {
    const familyRef = db.collection('families').doc(familyId);
    await familyRef.update({ currentBial: destinationUpaBial });
};

export const unassignFamilyFromBial = async (familyId: string): Promise<void> => {
    const familyRef = db.collection('families').doc(familyId);
    await familyRef.update({ currentBial: null });
};

export const searchAllFamilies = async (searchTerm: string = '', year?: number): Promise<Family[]> => {
    const familiesRef = db.collection('families');
    const yearTotalMap = new Map<string, number>();

    const [familiesSnapshot, logsSnapshot] = await Promise.all([
        familiesRef.get(),
        year !== undefined
            ? db.collection('titheLogs').where('year', '==', year).get()
            : Promise.resolve(null),
    ]);

    if (logsSnapshot) {
        logsSnapshot.forEach(doc => {
            const data = doc.data();
            const tithe = (data.tithe || {}) as Partial<Tithe>;
            const sum = Number(tithe.pathianRam || 0) + Number(tithe.ramthar || 0) + Number(tithe.tualchhung || 0);
            if (data.familyId) {
                yearTotalMap.set(data.familyId, (yearTotalMap.get(data.familyId) || 0) + sum);
            }
        });
    }

    const allFamilies: Family[] = familiesSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        yearTotal: yearTotalMap.get(doc.id) || 0,
    } as Family));

    // Sort on the full collection first so duplicate priority is preserved even when filtering
    let sorted = sortFamiliesWithPriority(allFamilies, family => family.yearTotal || 0);

    const filterTerm = searchTerm.trim().toLowerCase();
    if (filterTerm !== '') {
        sorted = sorted.filter(family =>
            family.name.toLowerCase().includes(filterTerm) ||
            family.ipSerialNo?.toString().includes(filterTerm) ||
            family.phone?.toLowerCase().includes(filterTerm)
        );
    }

    return sorted;
};


// --- REPORTING API ---
export const fetchMonthlyReport = async (year: number, month: string): Promise<AggregateReportData> => {
    const report: AggregateReportData = {};
    const logsQuery = db.collection('titheLogs').where('year', '==', year).where('month', '==', month);
    const logsSnapshot = await logsQuery.get();

    logsSnapshot.forEach(doc => {
        const { upaBial, tithe } = doc.data();
        if (!report[upaBial]) {
            report[upaBial] = { pathianRam: 0, ramthar: 0, tualchhung: 0, total: 0 };
        }
        report[upaBial].pathianRam += tithe.pathianRam;
        report[upaBial].ramthar += tithe.ramthar;
        report[upaBial].tualchhung += tithe.tualchhung;
        report[upaBial].total += tithe.pathianRam + tithe.ramthar + tithe.tualchhung;
    });

    return report;
};

export const fetchYearlyReport = async (year: number): Promise<AggregateReportData> => {
    const report: AggregateReportData = {};
    const logsQuery = db.collection('titheLogs').where('year', '==', year);
    const logsSnapshot = await logsQuery.get();
    
    logsSnapshot.forEach(doc => {
        const { upaBial, tithe } = doc.data();
        if (!report[upaBial]) {
            report[upaBial] = { pathianRam: 0, ramthar: 0, tualchhung: 0, total: 0 };
        }
        report[upaBial].pathianRam += tithe.pathianRam;
        report[upaBial].ramthar += tithe.ramthar;
        report[upaBial].tualchhung += tithe.tualchhung;
        report[upaBial].total += tithe.pathianRam + tithe.ramthar + tithe.tualchhung;
    });

    return report;
};

// For FamilyYearlyReport.tsx
export const fetchFamilyYearlyData = async (
    year: number,
    familyId: string
): Promise<{
    data: FamilyYearlyTitheData;
    familyInfo: { name: string; ipSerialNo: number | null; currentBial: string | null; phone?: string | null; yearBials: string[] };
}> => {
    const familyRef = db.collection('families').doc(familyId);
    const familySnap = await familyRef.get();

    if (!familySnap.exists) {
        throw new Error('Family not found.');
    }
    const familyData = familySnap.data()!;

    const yearlyData: FamilyYearlyTitheData = {};
    const yearBialsSet = new Set<string>();
    const logsQuery = db.collection('titheLogs').where('year', '==', year).where('familyId', '==', familyId);
    const logsSnapshot = await logsQuery.get();

    logsSnapshot.forEach(doc => {
        const log = doc.data();
        if (log.upaBial) {
            yearBialsSet.add(log.upaBial as string);
        }
        const existing = yearlyData[log.month] || { pathianRam: 0, ramthar: 0, tualchhung: 0 };
        const incoming = (log.tithe || {}) as Partial<Tithe>;
        yearlyData[log.month] = {
            pathianRam: existing.pathianRam + Number(incoming.pathianRam || 0),
            ramthar: existing.ramthar + Number(incoming.ramthar || 0),
            tualchhung: existing.tualchhung + Number(incoming.tualchhung || 0),
        };
    });

    const familyInfo = {
        name: familyData.name as string,
        ipSerialNo: (familyData.ipSerialNo as number | null) ?? null,
        currentBial: (familyData.currentBial as string | null) ?? null,
        phone: (familyData.phone as string | null) ?? null,
        yearBials: Array.from(yearBialsSet),
    };

    return { data: yearlyData, familyInfo };
};

// For BialYearlyFamilyReport.tsx
export const fetchBialYearlyFamilyData = async (year: number, upaBial: string): Promise<YearlyFamilyTotal[]> => {
    const familiesRef = db.collection('families');
    const logsRef = db.collection('titheLogs');
    const currentYear = new Date().getFullYear();

    const logsQuery = logsRef.where('year', '==', year).where('upaBial', '==', upaBial);
    const logsSnapshot = await logsQuery.get();

    const familyIdsInBialForYear = new Set<string>();
    const aggregatedTithes: { [familyId: string]: Tithe } = {};

    logsSnapshot.forEach(doc => {
        const { familyId, tithe } = doc.data();
        familyIdsInBialForYear.add(familyId);
        if (!aggregatedTithes[familyId]) {
            aggregatedTithes[familyId] = { pathianRam: 0, ramthar: 0, tualchhung: 0 };
        }
        aggregatedTithes[familyId].pathianRam += tithe.pathianRam;
        aggregatedTithes[familyId].ramthar += tithe.ramthar;
        aggregatedTithes[familyId].tualchhung += tithe.tualchhung;
    });

    if (year === currentYear) {
        const currentBialFamiliesQuery = familiesRef.where('currentBial', '==', upaBial);
        const currentBialFamiliesSnapshot = await currentBialFamiliesQuery.get();
        currentBialFamiliesSnapshot.forEach(doc => {
            const family = { id: doc.id, ...doc.data() } as Family;
            if (!familyIdsInBialForYear.has(family.id)) {
                familyIdsInBialForYear.add(family.id);
            }
        });
    }

    const uniqueFamilyIds = Array.from(familyIdsInBialForYear);

    if (uniqueFamilyIds.length === 0) {
        return [];
    }

    const familiesDocs: Family[] = [];
    const chunks: string[][] = [];
    for (let i = 0; i < uniqueFamilyIds.length; i += 10) {
        chunks.push(uniqueFamilyIds.slice(i, i + 10));
    }

    for (const chunk of chunks) {
        const chunkSnapshot = await familiesRef.where(firebase.firestore.FieldPath.documentId(), 'in', chunk).get();
        chunkSnapshot.forEach(doc => {
            familiesDocs.push({ id: doc.id, ...doc.data() } as Family);
        });
    }

    const reportData: YearlyFamilyTotal[] = familiesDocs.map(family => {
        const totalTithe = aggregatedTithes[family.id] || { pathianRam: 0, ramthar: 0, tualchhung: 0 };
        return {
            id: family.id,
            name: family.name,
            ipSerialNo: family.ipSerialNo,
            phone: family.phone ?? null,
            tithe: totalTithe
        };
    });
    
    return reportData.sort(compareFamiliesBySerialNo);
};


// --- BIAL MANAGEMENT API (YEAR-SPECIFIC) ---

const convertToNewBialInfo = (docData: any): BialInfo => {
    if (docData && Array.isArray(docData.vawngtu)) {
        return docData as BialInfo;
    }
    return { vawngtu: [] };
};

export const updateBialInfo = async (year: number, upaBial: string, data: BialInfo): Promise<void> => {
    const bialRef = db.collection('settings').doc(String(year)).collection('bialInfo').doc(upaBial);
    await bialRef.set({ ...data, lastUpdated: firebase.firestore.FieldValue.serverTimestamp() });
};

export const fetchAllBialInfo = async (year: number): Promise<Map<string, BialInfo>> => {
    const infoMap = new Map<string, BialInfo>(); 
    const snapshot = await db.collection('settings').doc(String(year)).collection('bialInfo').get();
    snapshot.forEach(doc => {
        infoMap.set(doc.id, convertToNewBialInfo(doc.data()));
    });
    return infoMap;
};

export const fetchBialInfo = async (year: number, upaBial: string): Promise<BialInfo | null> => {
    const docRef = db.collection('settings').doc(String(year)).collection('bialInfo').doc(upaBial);
    const docSnap = await docRef.get();
    if (docSnap.exists) {
        return convertToNewBialInfo(docSnap.data());
    }
    return null;
};

export const deleteBialInfo = async (year: number, upaBial: string): Promise<void> => {
    const bialRef = db.collection('settings').doc(String(year)).collection('bialInfo').doc(upaBial);
    await bialRef.delete();
};

// --- DASHBOARD ANALYTICS API ---

const createEmptyMonthlyMap = (): Record<string, MonthlyBialStats> => {
    const map: Record<string, MonthlyBialStats> = {};
    MONTHS.forEach(month => {
        map[month] = {
            month,
            pathianRam: 0,
            ramthar: 0,
            tualchhung: 0,
            total: 0,
            contributingFamilies: 0,
        };
    });
    return map;
};

export const fetchDashboardAnalytics = async (year: number): Promise<DashboardAnalyticsData> => {
    const [configuredBials, logsSnapshot, familiesSnapshot] = await Promise.all([
        fetchUpaBials(year),
        db.collection('titheLogs').where('year', '==', year).get(),
        db.collection('families').get(),
    ]);

    const bialSet = new Set<string>(configuredBials);
    const assignedCounts = new Map<string, number>();
    const familyMetaMap = new Map<string, { name: string; ipSerialNo: number | null; currentBial: string | null }>();
    let totalAssignedFamilies = 0;

    familiesSnapshot.forEach(doc => {
        const data = doc.data();
        const bial = (data.currentBial as string | null) || null;
        familyMetaMap.set(doc.id, {
            name: (data.name as string) || 'Unknown Family',
            ipSerialNo: typeof data.ipSerialNo === 'number' ? data.ipSerialNo : null,
            currentBial: bial,
        });
        if (bial) {
            assignedCounts.set(bial, (assignedCounts.get(bial) || 0) + 1);
            totalAssignedFamilies++;
        }
    });

    const wholeMonthly = createEmptyMonthlyMap();
    const wholeMonthlyFamilies: Record<string, Set<string>> = {};
    const wholeFamilySet = new Set<string>();
    const wholeFamilyTotals = new Map<string, { pathianRam: number; ramthar: number; tualchhung: number; total: number; lastBial: string }>();
    MONTHS.forEach(m => { wholeMonthlyFamilies[m] = new Set<string>(); });

    const byBial: Record<string, UpaBialAnalyticsSummary> = {};
    const bialFamilySets: Record<string, Set<string>> = {};
    const bialFamilyTotals: Record<string, Map<string, { pathianRam: number; ramthar: number; tualchhung: number; total: number }>> = {};
    const bialMonthlyFamilySets: Record<string, Record<string, Set<string>>> = {};

    const ensureBial = (bialName: string) => {
        if (!byBial[bialName]) {
            bialSet.add(bialName);
            byBial[bialName] = {
                upaBial: bialName,
                pathianRam: 0,
                ramthar: 0,
                tualchhung: 0,
                total: 0,
                contributingFamilies: 0,
                assignedFamilies: assignedCounts.get(bialName) || 0,
                monthly: createEmptyMonthlyMap(),
                topFamilies: [],
            };
            bialFamilySets[bialName] = new Set<string>();
            bialFamilyTotals[bialName] = new Map();
            bialMonthlyFamilySets[bialName] = {};
            MONTHS.forEach(m => { bialMonthlyFamilySets[bialName][m] = new Set<string>(); });
        }
    };

    configuredBials.forEach(ensureBial);

    let wholePathianRam = 0;
    let wholeRamthar = 0;
    let wholeTualchhung = 0;

    logsSnapshot.forEach(doc => {
        const data = doc.data();
        const upaBial = data.upaBial as string;
        const month = data.month as string;
        const familyId = data.familyId as string;
        const tithe = (data.tithe || {}) as Partial<Tithe>;

        const ptr = Number(tithe.pathianRam || 0);
        const rt = Number(tithe.ramthar || 0);
        const tch = Number(tithe.tualchhung || 0);
        const sum = ptr + rt + tch;

        if (!upaBial || !month) return;
        ensureBial(upaBial);

        const bialSummary = byBial[upaBial];
        bialSummary.pathianRam += ptr;
        bialSummary.ramthar += rt;
        bialSummary.tualchhung += tch;
        bialSummary.total += sum;

        wholePathianRam += ptr;
        wholeRamthar += rt;
        wholeTualchhung += tch;

        if (bialSummary.monthly[month]) {
            bialSummary.monthly[month].pathianRam += ptr;
            bialSummary.monthly[month].ramthar += rt;
            bialSummary.monthly[month].tualchhung += tch;
            bialSummary.monthly[month].total += sum;
        }
        if (wholeMonthly[month]) {
            wholeMonthly[month].pathianRam += ptr;
            wholeMonthly[month].ramthar += rt;
            wholeMonthly[month].tualchhung += tch;
            wholeMonthly[month].total += sum;
        }

        if (sum > 0 && familyId) {
            wholeFamilySet.add(familyId);
            bialFamilySets[upaBial].add(familyId);
            if (wholeMonthlyFamilies[month]) {
                wholeMonthlyFamilies[month].add(familyId);
            }
            if (bialMonthlyFamilySets[upaBial][month]) {
                bialMonthlyFamilySets[upaBial][month].add(familyId);
            }

            const existingWhole = wholeFamilyTotals.get(familyId);
            if (existingWhole) {
                existingWhole.pathianRam += ptr;
                existingWhole.ramthar += rt;
                existingWhole.tualchhung += tch;
                existingWhole.total += sum;
                existingWhole.lastBial = upaBial;
            } else {
                wholeFamilyTotals.set(familyId, {
                    pathianRam: ptr,
                    ramthar: rt,
                    tualchhung: tch,
                    total: sum,
                    lastBial: upaBial,
                });
            }

            const existingBial = bialFamilyTotals[upaBial].get(familyId);
            if (existingBial) {
                existingBial.pathianRam += ptr;
                existingBial.ramthar += rt;
                existingBial.tualchhung += tch;
                existingBial.total += sum;
            } else {
                bialFamilyTotals[upaBial].set(familyId, {
                    pathianRam: ptr,
                    ramthar: rt,
                    tualchhung: tch,
                    total: sum,
                });
            }
        }
    });

    const buildTopFamilies = (
        totalsMap: Map<string, { pathianRam: number; ramthar: number; tualchhung: number; total: number; lastBial?: string }>,
        fixedBial?: string
    ): TopFamilyContribution[] => {
        const list: TopFamilyContribution[] = [];
        totalsMap.forEach((vals, familyId) => {
            if (vals.total <= 0) return;
            const meta = familyMetaMap.get(familyId);
            if (!meta) return;
            list.push({
                familyId,
                name: meta.name,
                ipSerialNo: meta.ipSerialNo,
                upaBial: fixedBial || meta.currentBial || vals.lastBial || 'Unassigned',
                pathianRam: vals.pathianRam,
                ramthar: vals.ramthar,
                tualchhung: vals.tualchhung,
                total: vals.total,
            });
        });
        list.sort((a, b) => {
            if (b.total !== a.total) return b.total - a.total;
            return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        });
        return list.slice(0, 10);
    };

    MONTHS.forEach(m => {
        wholeMonthly[m].contributingFamilies = wholeMonthlyFamilies[m].size;
    });

    Object.keys(byBial).forEach(bialName => {
        byBial[bialName].contributingFamilies = bialFamilySets[bialName].size;
        byBial[bialName].topFamilies = buildTopFamilies(bialFamilyTotals[bialName], bialName);
        MONTHS.forEach(m => {
            byBial[bialName].monthly[m].contributingFamilies = bialMonthlyFamilySets[bialName][m].size;
        });
    });

    const topFamiliesWholeChurch = buildTopFamilies(wholeFamilyTotals);

    const sortedBials = Array.from(bialSet).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );

    return {
        year,
        upaBials: sortedBials,
        wholeChurch: {
            pathianRam: wholePathianRam,
            ramthar: wholeRamthar,
            tualchhung: wholeTualchhung,
            total: wholePathianRam + wholeRamthar + wholeTualchhung,
            contributingFamilies: wholeFamilySet.size,
            totalAssignedFamilies,
            monthly: wholeMonthly,
        },
        byBial,
        topFamiliesWholeChurch,
    };
};
