import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { OperationType, handleFirestoreError } from './firestoreError';
import {
  ColdChainChecklist,
  DonorTrustRecord,
  SurplusListing,
} from '../types/network';
import { AUTO_FLAG_REPORT_THRESHOLD, generatePinCode, normalizeDonorKey } from '../utils/integrity';

const photoCache = new Map<string, string>();

function trunc(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function mapListingDoc(id: string, data: DocumentData): SurplusListing {
  const currentUid = auth.currentUser?.uid;
  const cachedPhoto = photoCache.get(id);
  const storedImageUrl =
    typeof data.imageUrl === 'string' && data.imageUrl.trim() ? data.imageUrl.trim() : '';
  return {
    id,
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : undefined,
    title: String(data.title || ''),
    donorName: String(data.donorName || ''),
    donorKey: String(data.donorKey || normalizeDonorKey(String(data.donorName || ''))),
    distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : 1.0,
    weightKg: typeof data.weightKg === 'number' ? data.weightKg : 0,
    portions: typeof data.portions === 'number' ? data.portions : 0,
    crates: typeof data.crates === 'number' ? data.crates : 1,
    category:
      data.category === 'bakery' || data.category === 'prepared' ? data.category : 'produce',
    storageKind:
      data.storageKind === 'ambient' || data.storageKind === 'urgent'
        ? data.storageKind
        : 'chilled',
    storageLabel: typeof data.storageLabel === 'string' ? data.storageLabel : 'Chilled (≤4°C)',
    pickupWindow: String(data.pickupWindow || ''),
    expiresAt: String(data.expiresAt || ''),
    preparedLabel: typeof data.preparedLabel === 'string' ? data.preparedLabel : 'Made today',
    bestBeforeLabel: typeof data.bestBeforeLabel === 'string' ? data.bestBeforeLabel : 'Same day',
    imageUrl: cachedPhoto || storedImageUrl,
    imageAlt: typeof data.imageAlt === 'string' ? data.imageAlt : String(data.title || 'Surplus food'),
    hasPhotoDoc: Boolean(data.hasPhotoDoc),
    photoCapturedLive: Boolean(data.photoCapturedLive),
    photoCapturedAt: String(data.photoCapturedAt || ''),
    photoHash: typeof data.photoHash === 'string' ? data.photoHash : undefined,
    photoDHash: typeof data.photoDHash === 'string' ? data.photoDHash : undefined,
    gpsCoords: data.gpsCoords && typeof data.gpsCoords === 'object' ? data.gpsCoords : undefined,
    aiCheck: data.aiCheck && typeof data.aiCheck === 'object' ? data.aiCheck : undefined,
    moderationStatus:
      data.moderationStatus === 'pending' ||
      data.moderationStatus === 'flagged' ||
      data.moderationStatus === 'rejected'
        ? data.moderationStatus
        : 'approved',
    reportCount: typeof data.reportCount === 'number' ? data.reportCount : 0,
    reports: [],
    address: String(data.address || ''),
    loadingBayNotes: typeof data.loadingBayNotes === 'string' ? data.loadingBayNotes : '',
    contactName: 'Available on pickup pass',
    contactPhone: 'Visible after reservation',
    allergens: Array.isArray(data.allergens)
      ? data.allergens.filter((x): x is string => typeof x === 'string').slice(0, 10)
      : [],
    description: typeof data.description === 'string' ? data.description : '',
    reserved: Boolean(data.reserved),
    reservedBy: typeof data.reservedByName === 'string' && data.reservedByName ? data.reservedByName : undefined,
    reservedByUid:
      typeof data.reservedByUid === 'string' && data.reservedByUid
        ? data.reservedByUid
        : undefined,
    reservedAt: typeof data.reservedAt === 'string' && data.reservedAt ? data.reservedAt : undefined,
    completed: Boolean(data.completed),
    completedAt: typeof data.completedAt === 'string' && data.completedAt ? data.completedAt : undefined,
    passCode: typeof data.passCode === 'string' && data.passCode ? data.passCode : undefined,
    handoffConfirmation:
      data.handoffConfirmation && typeof data.handoffConfirmation === 'object'
        ? data.handoffConfirmation
        : undefined,
    checklist:
      data.checklist && typeof data.checklist === 'object' ? data.checklist : undefined,
    createdByUser: Boolean(currentUid && data.ownerUid === currentUid),
  };
}

export function subscribePublicApprovedListings(
  onUpdate: (listings: SurplusListing[]) => void
): () => void {
  const path = 'listings';
  const q = query(
    collection(db, path),
    where('moderationStatus', '==', 'approved'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapListingDoc(d.id, d.data()));
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAdminAllListings(
  onUpdate: (listings: SurplusListing[]) => void
): () => void {
  const path = 'listings';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapListingDoc(d.id, d.data()));
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeOwnerListings(
  uid: string,
  onUpdate: (listings: SurplusListing[]) => void
): () => void {
  const path = 'listings';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapListingDoc(d.id, d.data()));
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeReservedListings(
  uid: string,
  onUpdate: (listings: SurplusListing[]) => void
): () => void {
  const path = 'listings';
  const q = query(collection(db, path), where('reservedByUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapListingDoc(d.id, d.data()));
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchListingPhoto(listingId: string): Promise<string | null> {
  if (photoCache.has(listingId)) {
    return photoCache.get(listingId) ?? null;
  }
  const path = `listingPhotos/${listingId}`;
  try {
    const snap = await getDoc(doc(db, 'listingPhotos', listingId));
    if (!snap.exists()) return null;
    const dataUrl = snap.data().dataUrl;
    if (typeof dataUrl === 'string' && dataUrl) {
      photoCache.set(listingId, dataUrl);
      return dataUrl;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchDonorTrustRecord(donorUid: string): Promise<DonorTrustRecord | null> {
  const path = `donorTrust/${donorUid}`;
  try {
    const snap = await getDoc(doc(db, 'donorTrust', donorUid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      donorUid,
      donorKey: normalizeDonorKey(String(d.donorName || donorUid)),
      donorName: String(d.donorName || ''),
      verified: Boolean(d.verified),
      completedPickups: Number(d.completedPickups) || 0,
      ratingSum: Number(d.ratingSum) || 0,
      ratingCount: Number(d.ratingCount) || 0,
      reportCount: Number(d.reportCount) || 0,
      suspended: Boolean(d.suspended),
    };
  } catch {
    return null;
  }
}

export async function fetchPrivateHandoff(
  listingId: string
): Promise<{ contactName: string; contactPhone: string; handoffPin: string } | null> {
  const path = `listings/${listingId}/private/handoff`;
  try {
    const snap = await getDoc(doc(db, 'listings', listingId, 'private', 'handoff'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      contactName: String(d.contactName || ''),
      contactPhone: String(d.contactPhone || ''),
      handoffPin: String(d.handoffPin || ''),
    };
  } catch {
    return null;
  }
}

export async function ensureDonorTrustDoc(uid: string, donorName: string): Promise<DonorTrustRecord> {
  const ref = doc(db, 'donorTrust', uid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    const d = existing.data();
    return {
      donorUid: uid,
      donorKey: normalizeDonorKey(donorName),
      donorName: String(d.donorName || donorName),
      verified: Boolean(d.verified),
      completedPickups: Number(d.completedPickups) || 0,
      ratingSum: Number(d.ratingSum) || 0,
      ratingCount: Number(d.ratingCount) || 0,
      reportCount: Number(d.reportCount) || 0,
      suspended: Boolean(d.suspended),
    };
  }

  const cleanName = trunc(donorName, 120) || 'Local Donor';
  try {
    await setDoc(ref, {
      donorUid: uid,
      donorName: cleanName,
      verified: false,
      completedPickups: 0,
      ratingSum: 0,
      ratingCount: 0,
      reportCount: 0,
      suspended: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `donorTrust/${uid}`);
  }
  return {
    donorUid: uid,
    donorKey: normalizeDonorKey(cleanName),
    donorName: cleanName,
    verified: false,
    completedPickups: 0,
    ratingSum: 0,
    ratingCount: 0,
    reportCount: 0,
    suspended: false,
  };
}

export async function createCloudListing(
  listing: SurplusListing,
  isAdminUser: boolean
): Promise<SurplusListing> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google before posting surplus food.');

  const listingId = listing.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100) || `post-${Date.now()}`;
  const trust = await ensureDonorTrustDoc(user.uid, listing.donorName);
  const canAutoApprove = isAdminUser || (trust.verified && !trust.suspended);
  const moderationStatus = canAutoApprove ? 'approved' : 'pending';

  const isDataUrl = listing.imageUrl.startsWith('data:image/');
  if (isDataUrl && listing.imageUrl.length > 350000) {
    throw new Error('Captured photo is too large to upload. Retake the photo and try again.');
  }

  const payload: Record<string, unknown> = {
    ownerUid: user.uid,
    title: trunc(listing.title, 140),
    donorName: trunc(listing.donorName, 120),
    donorKey: trunc(listing.donorKey || normalizeDonorKey(listing.donorName), 120),
    distanceKm: Math.max(0, Math.min(500, Number(listing.distanceKm) || 1.2)),
    weightKg: Math.max(1, Math.min(1000, Number(listing.weightKg) || 1)),
    portions: Math.max(1, Math.min(20000, Math.round(Number(listing.portions) || 2))),
    crates: Math.max(1, Math.min(1000, Math.round(Number(listing.crates) || 1))),
    category: listing.category,
    storageKind: listing.storageKind,
    storageLabel: trunc(listing.storageLabel, 120),
    pickupWindow: trunc(listing.pickupWindow, 120),
    expiresAt: trunc(listing.expiresAt, 64),
    preparedLabel: trunc(listing.preparedLabel, 80),
    bestBeforeLabel: trunc(listing.bestBeforeLabel, 80),
    imageUrl: isDataUrl ? '' : trunc(listing.imageUrl, 300),
    imageAlt: trunc(listing.imageAlt, 200),
    hasPhotoDoc: isDataUrl,
    photoCapturedLive: Boolean(listing.photoCapturedLive),
    photoCapturedAt: trunc(listing.photoCapturedAt, 64),
    moderationStatus,
    reportCount: 0,
    address: trunc(listing.address, 240),
    loadingBayNotes: trunc(listing.loadingBayNotes, 400),
    allergens: listing.allergens.slice(0, 10).map((a) => trunc(a, 40)),
    description: trunc(listing.description, 600),
    reserved: false,
    completed: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (listing.photoHash) payload.photoHash = trunc(listing.photoHash, 128);
  if (listing.photoDHash) payload.photoDHash = trunc(listing.photoDHash, 64);
  if (listing.gpsCoords) {
    payload.gpsCoords = {
      lat: listing.gpsCoords.lat,
      lng: listing.gpsCoords.lng,
      ...(typeof listing.gpsCoords.accuracyMeters === 'number'
        ? { accuracyMeters: Math.min(50000, Math.max(0, listing.gpsCoords.accuracyMeters)) }
        : {}),
      capturedAt: trunc(listing.gpsCoords.capturedAt, 64),
    };
  }
  if (listing.aiCheck) {
    payload.aiCheck = {
      approved: Boolean(listing.aiCheck.approved),
      isFood: Boolean(listing.aiCheck.isFood),
      matchesCategory: Boolean(listing.aiCheck.matchesCategory),
      looksFreshAndSafe: Boolean(listing.aiCheck.looksFreshAndSafe),
      notScreenshotOrStock: Boolean(listing.aiCheck.notScreenshotOrStock),
      confidence: Math.max(0, Math.min(1, Number(listing.aiCheck.confidence) || 0)),
      summary: trunc(listing.aiCheck.summary, 300),
      issues: listing.aiCheck.issues.slice(0, 5).map((i) => trunc(i, 120)),
      checkedAt: trunc(listing.aiCheck.checkedAt, 64),
    };
  }

  const batch = writeBatch(db);
  const listingRef = doc(db, 'listings', listingId);
  const handoffRef = doc(db, 'listings', listingId, 'private', 'handoff');
  const pin = generatePinCode();

  batch.set(listingRef, payload);
  batch.set(handoffRef, {
    listingId,
    ownerUid: user.uid,
    contactName: trunc(listing.contactName || user.displayName || 'Donor contact', 100),
    contactPhone: trunc(listing.contactPhone || 'Provided at bay', 40),
    handoffPin: pin,
    updatedAt: serverTimestamp(),
  });

  if (isDataUrl) {
    const photoRef = doc(db, 'listingPhotos', listingId);
    batch.set(photoRef, {
      listingId,
      ownerUid: user.uid,
      dataUrl: listing.imageUrl,
      createdAt: serverTimestamp(),
    });
    photoCache.set(listingId, listing.imageUrl);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `listings/${listingId}`);
  }

  return {
    ...listing,
    id: listingId,
    ownerUid: user.uid,
    moderationStatus,
    hasPhotoDoc: isDataUrl,
    handoffPin: pin,
    createdByUser: true,
  };
}

export async function toggleCloudReserve(
  listing: SurplusListing,
  orgName: string
): Promise<{ reserved: boolean; passCode?: string; handoffPin?: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to reserve or release pickups.');

  const listingRef = doc(db, 'listings', listing.id);
  const handoffRef = doc(db, 'listings', listing.id, 'private', 'handoff');

  if (!listing.reserved) {
    const passCode = `ZW-${generatePinCode()}`;
    const pin = generatePinCode();
    const batch = writeBatch(db);
    batch.update(listingRef, {
      reserved: true,
      reservedByUid: user.uid,
      reservedByName: trunc(orgName || user.displayName || 'Verified NGO Partner', 120),
      reservedAt: new Date().toISOString(),
      passCode,
      checklist: {
        tempVerified: false,
        sealsInspected: false,
        weightConfirmed: false,
        receiptSigned: false,
      },
      updatedAt: serverTimestamp(),
    });
    batch.update(handoffRef, {
      handoffPin: pin,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `listings/${listing.id}`);
    }
    return { reserved: true, passCode, handoffPin: pin };
  }

  try {
    await updateDoc(listingRef, {
      reserved: false,
      reservedByUid: '',
      reservedByName: '',
      reservedAt: '',
      passCode: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listing.id}`);
  }
  return { reserved: false };
}

export async function updateCloudChecklist(
  listingId: string,
  checklist: ColdChainChecklist
): Promise<void> {
  const path = `listings/${listingId}`;
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      checklist,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeCloudPickup(
  listing: SurplusListing,
  actualWeightKg: number,
  rating: number,
  enteredPin: string,
  confirmedBy: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to confirm pickup handoff.');

  const secret = await fetchPrivateHandoff(listing.id);
  const expectedPin = secret?.handoffPin || listing.handoffPin || '';
  if (!expectedPin || enteredPin.trim() !== expectedPin.trim()) {
    return false;
  }

  const safeWeight = Math.max(1, Math.min(1000, Number(actualWeightKg) || listing.weightKg));
  const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
  const weightTolerance = Math.max(2, listing.weightKg * 0.2);
  const confirmedAt = new Date().toISOString();

  const batch = writeBatch(db);
  batch.update(doc(db, 'listings', listing.id), {
    completed: true,
    completedAt: confirmedAt,
    handoffConfirmation: {
      actualWeightKg: safeWeight,
      conditionRating: safeRating,
      weightMatched: Math.abs(safeWeight - listing.weightKg) <= weightTolerance,
      confirmedBy: trunc(confirmedBy || user.displayName || 'Verified NGO Partner', 120),
      confirmedAt,
    },
    checklist: {
      tempVerified: true,
      sealsInspected: true,
      weightConfirmed: true,
      receiptSigned: true,
    },
    updatedAt: serverTimestamp(),
  });

  if (listing.ownerUid && listing.ownerUid !== user.uid) {
    const trustRef = doc(db, 'donorTrust', listing.ownerUid);
    const trustSnap = await getDoc(trustRef);
    if (trustSnap.exists()) {
      const td = trustSnap.data();
      batch.update(trustRef, {
        verified: true,
        completedPickups: (Number(td.completedPickups) || 0) + 1,
        ratingSum: (Number(td.ratingSum) || 0) + safeRating,
        ratingCount: (Number(td.ratingCount) || 0) + 1,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `listings/${listing.id}`);
  }
  return true;
}

export async function reportCloudListing(
  listing: SurplusListing,
  reason: string,
  note: string,
  reportedBy: string
): Promise<{ flagged: boolean; nextCount: number }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to report a suspicious listing.');

  const reportId = `rep-${Date.now()}`;
  const currentCount = listing.reportCount ?? listing.reports.length;
  const nextCount = currentCount + 1;
  const shouldFlag = nextCount >= AUTO_FLAG_REPORT_THRESHOLD;

  const batch = writeBatch(db);
  batch.set(doc(db, 'listings', listing.id, 'reports', reportId), {
    listingId: listing.id,
    reporterUid: user.uid,
    reportedBy: trunc(reportedBy || user.displayName || 'Community Member', 120),
    reason: trunc(reason, 120),
    note: trunc(note, 400),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'listings', listing.id), {
    reportCount: nextCount,
    moderationStatus: shouldFlag ? 'flagged' : listing.moderationStatus,
    updatedAt: serverTimestamp(),
  });

  if (listing.ownerUid && listing.ownerUid !== user.uid) {
    const trustRef = doc(db, 'donorTrust', listing.ownerUid);
    const trustSnap = await getDoc(trustRef);
    if (trustSnap.exists()) {
      const td = trustSnap.data();
      batch.update(trustRef, {
        reportCount: (Number(td.reportCount) || 0) + 1,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `listings/${listing.id}/reports/${reportId}`);
  }
  return { flagged: shouldFlag, nextCount };
}

export async function approveCloudListing(listing: SurplusListing): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'listings', listing.id), {
    moderationStatus: 'approved',
    updatedAt: serverTimestamp(),
  });
  if (listing.ownerUid) {
    const trustRef = doc(db, 'donorTrust', listing.ownerUid);
    const snap = await getDoc(trustRef);
    if (snap.exists()) {
      batch.update(trustRef, {
        verified: true,
        suspended: false,
        updatedAt: serverTimestamp(),
      });
    }
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listing.id}`);
  }
}

export async function rejectCloudListing(
  listing: SurplusListing,
  suspendDonor: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'listings', listing.id), {
    moderationStatus: 'rejected',
    reserved: false,
    reservedByUid: '',
    reservedByName: '',
    passCode: '',
    updatedAt: serverTimestamp(),
  });
  if (suspendDonor && listing.ownerUid) {
    const trustRef = doc(db, 'donorTrust', listing.ownerUid);
    const snap = await getDoc(trustRef);
    if (snap.exists()) {
      batch.update(trustRef, {
        suspended: true,
        verified: false,
        updatedAt: serverTimestamp(),
      });
    }
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listing.id}`);
  }
}

export async function deleteCloudListing(listing: SurplusListing): Promise<void> {
  try {
    await deleteDoc(doc(db, 'listings', listing.id));
    if (listing.hasPhotoDoc) {
      await deleteDoc(doc(db, 'listingPhotos', listing.id)).catch(() => {});
    }
    await deleteDoc(doc(db, 'listings', listing.id, 'private', 'handoff')).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `listings/${listing.id}`);
  }
}

export async function fetchListingReports(listingId: string): Promise<SurplusListing['reports']> {
  const path = `listings/${listingId}/reports`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(25)));
    return snap.docs.map((d) => {
      const r = d.data();
      return {
        id: d.id,
        reason: String(r.reason || ''),
        note: String(r.note || ''),
        reportedBy: String(r.reportedBy || 'Member'),
        createdAt:
          r.createdAt && typeof r.createdAt.toDate === 'function'
            ? r.createdAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}
