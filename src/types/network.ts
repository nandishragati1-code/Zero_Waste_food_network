export type SurplusCategory = 'bakery' | 'produce' | 'prepared';

export type StorageKind = 'ambient' | 'chilled' | 'urgent';

export type UserRole = 'donor' | 'ngo';

export type ModerationStatus = 'approved' | 'pending' | 'flagged' | 'rejected';

export interface GpsCoords {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  capturedAt: string;
}

export interface AiPhotoCheck {
  approved: boolean;
  isFood: boolean;
  matchesCategory: boolean;
  looksFreshAndSafe: boolean;
  notScreenshotOrStock: boolean;
  confidence: number;
  summary: string;
  issues: string[];
  checkedAt: string;
}

export interface ListingReport {
  id: string;
  reason: string;
  note: string;
  reportedBy: string;
  createdAt: string;
}

export interface HandoffConfirmation {
  actualWeightKg: number;
  conditionRating: number; // 1 to 5
  weightMatched: boolean;
  confirmedBy: string;
  confirmedAt: string;
}

export interface ColdChainChecklist {
  tempVerified: boolean;
  sealsInspected: boolean;
  weightConfirmed: boolean;
  receiptSigned: boolean;
}

export interface DonorTrustRecord {
  donorKey: string;
  donorUid?: string;
  donorName: string;
  verified: boolean;
  completedPickups: number;
  ratingSum: number;
  ratingCount: number;
  reportCount: number;
  suspended: boolean;
}

export interface SurplusListing {
  id: string;
  ownerUid?: string;
  title: string;
  donorName: string;
  donorKey: string;
  distanceKm: number;
  weightKg: number;
  portions: number;
  crates: number;
  category: SurplusCategory;
  storageKind: StorageKind;
  storageLabel: string;
  pickupWindow: string;
  expiresAt: string;
  preparedLabel: string;
  bestBeforeLabel: string;
  imageUrl: string;
  imageAlt: string;
  hasPhotoDoc?: boolean;
  photoCapturedLive: boolean;
  photoCapturedAt: string;
  photoHash?: string;
  photoDHash?: string;
  gpsCoords?: GpsCoords;
  aiCheck?: AiPhotoCheck;
  moderationStatus: ModerationStatus;
  reportCount?: number;
  reports: ListingReport[];
  address: string;
  loadingBayNotes: string;
  contactName: string;
  contactPhone: string;
  allergens: string[];
  description: string;
  reserved: boolean;
  reservedBy?: string;
  reservedByUid?: string;
  reservedAt?: string;
  completed?: boolean;
  completedAt?: string;
  passCode?: string;
  handoffPin?: string;
  handoffConfirmation?: HandoffConfirmation;
  createdByUser?: boolean;
  checklist?: ColdChainChecklist;
}

export interface UserProfile {
  uid?: string;
  role: UserRole;
  organization: string;
  contactName: string;
  email: string;
  registrationId?: string;
  businessType?: string;
  hasColdChain?: boolean;
  dailyMealsServed?: number;
  neighborhood?: string;
  joinedAt: string;
}

export interface NetworkMetrics {
  baseRescuedKg: number;
  baseDonors: number;
  baseNgos: number;
  avgMatchMinutes: number;
}

export type AuthModalMode = 'signin' | 'join' | 'donor' | 'ngo';

export type InfoDocKey = 'donor-guidelines' | 'ngo-verification' | 'food-safety';

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'warning';
  actionLabel?: string;
  onAction?: () => void;
}
