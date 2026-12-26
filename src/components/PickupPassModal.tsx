import { useEffect, useState } from 'react';
import {
  X,
  MapPin,
  Clock,
  Phone,
  Package,
  Snowflake,
  CheckCircle2,
  Trash2,
  BadgeCheck,
  ShieldCheck,
  Flag,
  Star,
  AlertCircle,
} from 'lucide-react';
import { ColdChainChecklist, DonorTrustRecord, SurplusListing } from '../types/network';
import { REPORT_REASONS } from '../data/seedData';
import { formatGpsShort, isListingExpired } from '../utils/integrity';
import { ResilientImage } from './ResilientImage';

interface PickupPassModalProps {
  listing: SurplusListing | null;
  donorTrust?: DonorTrustRecord;
  nowMs: number;
  onClose: () => void;
  onToggleReserve: (id: string) => void;
  onUpdateChecklist: (id: string, key: keyof ColdChainChecklist, value: boolean) => void;
  onCompletePickup: (id: string, actualWeightKg: number, rating: number, enteredPin: string) => boolean;
  onReportListing: (id: string, reason: string, note: string) => void;
  onDeleteListing: (id: string) => void;
}

const CHECKLIST_ITEMS: { key: keyof ColdChainChecklist; label: string; detail: string }[] = [
  {
    key: 'tempVerified',
    label: 'Verify storage temperature',
    detail: 'Confirm ambient, chilled (≤4°C), or hot-held range before loading.',
  },
  {
    key: 'sealsInspected',
    label: 'Inspect crate liners & seals',
    detail: 'Ensure food containers are covered, labeled, and free from damage.',
  },
  {
    key: 'weightConfirmed',
    label: 'Confirm crate count & weight',
    detail: 'Verify total kg matches the posted listing for the impact ledger.',
  },
  {
    key: 'receiptSigned',
    label: 'Log donor handoff receipt',
    detail: 'Acknowledge pickup with the on-site donor contact.',
  },
];

export function PickupPassModal({
  listing,
  donorTrust,
  nowMs,
  onClose,
  onToggleReserve,
  onUpdateChecklist,
  onCompletePickup,
  onReportListing,
  onDeleteListing,
}: PickupPassModalProps) {
  const [enteredPin, setEnteredPin] = useState('');
  const [actualWeight, setActualWeight] = useState('');
  const [rating, setRating] = useState(5);
  const [pinError, setPinError] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportNote, setReportNote] = useState('');

  useEffect(() => {
    if (listing) {
      setEnteredPin('');
      setActualWeight(String(listing.weightKg));
      setRating(5);
      setPinError(null);
      setReportOpen(false);
      setReportNote('');
    }
  }, [listing]);

  useEffect(() => {
    if (!listing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listing, onClose]);

  if (!listing) return null;

  const isUrgent = listing.storageKind === 'urgent';
  const isChilled = listing.storageKind === 'chilled';
  const StorageIcon = isUrgent ? Clock : isChilled ? Snowflake : Package;
  const expired = isListingExpired(listing, nowMs);
  const flagged = listing.moderationStatus === 'flagged';
  const pending = listing.moderationStatus === 'pending';

  const avgRating =
    donorTrust && donorTrust.ratingCount > 0
      ? (donorTrust.ratingSum / donorTrust.ratingCount).toFixed(1)
      : null;

  const checklist: ColdChainChecklist = listing.checklist ?? {
    tempVerified: false,
    sealsInspected: false,
    weightConfirmed: false,
    receiptSigned: false,
  };
  const completedChecks = Object.values(checklist).filter(Boolean).length;

  const handleConfirmComplete = () => {
    setPinError(null);
    const weightNum = Number(actualWeight);
    if (!enteredPin.trim()) {
      setPinError('Enter the 4-digit handoff PIN shown on the donor pass.');
      return;
    }
    if (Number.isNaN(weightNum) || weightNum <= 0) {
      setPinError('Enter the actual weight received in kilograms.');
      return;
    }
    const ok = onCompletePickup(listing.id, weightNum, rating, enteredPin.trim());
    if (!ok) {
      setPinError('Incorrect handoff PIN. Ask the donor to confirm their 4-digit code.');
    }
  };

  const handleSubmitReport = () => {
    onReportListing(listing.id, reportReason, reportNote.trim());
    setReportOpen(false);
    setReportNote('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pickup-pass-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter bg-light-surface-container-lowest border border-light-outline-variant rounded-lg w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="relative shrink-0">
          <ResilientImage
            src={listing.imageUrl}
            alt={listing.imageAlt}
            fallbackLabel={listing.title}
            className="w-full h-52 sm:h-60 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" aria-hidden="true" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pickup details"
            className="absolute top-3 right-3 inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest/95 text-light-on-surface hover:bg-light-surface-container-lowest cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm ${
                isUrgent
                  ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                  : 'bg-light-secondary-container text-light-on-secondary-container'
              }`}
            >
              <StorageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{listing.storageLabel}</span>
            </span>
          </div>

          <div className="absolute bottom-4 left-6 right-6 text-white">
            <p className="font-body text-body-sm text-[#EEF2EB] flex flex-wrap items-center gap-x-1.5">
              <span>{listing.donorName}</span>
              {donorTrust?.verified && (
                <BadgeCheck className="w-4 h-4 text-[#86D89C] inline shrink-0" aria-label="Verified donor" />
              )}
              <span aria-hidden="true">·</span>
              <span>
                {avgRating ? `${avgRating}/5` : 'New donor'}
                {donorTrust ? ` (${donorTrust.completedPickups} pickups)` : ''}
              </span>
            </p>
            <h2 id="pickup-pass-title" className="font-headline text-headline-lg text-white">
              {listing.title}
            </h2>
          </div>
        </div>

        <div className="overflow-y-auto px-6 py-5 flex flex-col gap-5">
          {/* Authenticity Proof Summary */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-4 border-b border-light-outline-variant font-body text-body-sm text-light-on-surface-variant">
            <span className="inline-flex items-center gap-1.5 text-light-primary">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{listing.photoCapturedLive ? 'Live camera capture' : 'Photo attached'}</span>
            </span>
            {listing.aiCheck?.approved && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-light-primary">
                  AI food check passed ({Math.round(listing.aiCheck.confidence * 100)}%)
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{listing.preparedLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Best before: {listing.bestBeforeLabel}</span>
            {listing.gpsCoords && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[12px]">GPS {formatGpsShort(listing.gpsCoords)}</span>
              </>
            )}
          </div>

          {flagged && (
            <div className="p-3 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                This listing is paused after {listing.reports.length} community reports and is awaiting moderator review.
              </span>
            </div>
          )}

          {pending && (
            <div className="p-3 rounded bg-light-surface-container-low border border-warning/30 text-light-on-surface font-body text-body-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
              <span>
                Submitted by a new donor. It is awaiting moderator approval in the Review Queue before NGOs can reserve it.
              </span>
            </div>
          )}

          {/* Summary Stats Row */}
          <div className="grid grid-cols-3 gap-4 pb-5 border-b border-light-outline-variant">
            <div>
              <p className="font-body text-body-sm text-light-on-surface-variant">Posted weight</p>
              <p className="font-mono text-title-md tabular-nums text-light-on-surface">{listing.weightKg} kg</p>
            </div>
            <div>
              <p className="font-body text-body-sm text-light-on-surface-variant">Estimated yield</p>
              <p className="font-mono text-title-md tabular-nums text-light-primary">~{listing.portions} portions</p>
            </div>
            <div>
              <p className="font-body text-body-sm text-light-on-surface-variant">Containers</p>
              <p className="font-mono text-title-md tabular-nums text-light-on-surface">
                {listing.crates} {listing.crates === 1 ? 'crate' : 'crates'}
              </p>
            </div>
          </div>

          {/* Loading Bay & Contact Details */}
          <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-4 flex flex-col gap-3">
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-light-primary shrink-0 mt-1" aria-hidden="true" />
              <div>
                <p className="font-label text-label-md text-light-on-surface">Pickup window</p>
                <p className="font-body text-body-sm text-light-on-surface-variant">{listing.pickupWindow}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-light-primary shrink-0 mt-1" aria-hidden="true" />
              <div>
                <p className="font-label text-label-md text-light-on-surface">{listing.address}</p>
                <p className="font-body text-body-sm text-light-on-surface-variant">{listing.loadingBayNotes}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 text-light-primary shrink-0 mt-1" aria-hidden="true" />
              <div>
                <p className="font-label text-label-md text-light-on-surface">
                  {listing.contactName} <span aria-hidden="true">·</span>{' '}
                  <span className="font-mono font-medium">{listing.contactPhone}</span>
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Allergens: {listing.allergens.join(', ')}
                </p>
              </div>
            </div>
          </div>

          {/* Digital Pickup Pass, PIN Confirmation & Cold-Chain Checklist */}
          {listing.reserved && (
            <div className="border border-light-outline-variant rounded p-4 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-outline-variant">
                <div>
                  <p className="font-label text-label-sm uppercase tracking-widest text-light-primary">
                    {listing.completed ? 'Verified Handoff Receipt' : 'Active Pickup Pass'}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Reserved by {listing.reservedBy || 'Verified NGO Partner'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-body-sm tabular-nums text-light-primary bg-light-secondary-container px-2.5 py-1 rounded">
                    {listing.passCode}
                  </span>
                  {listing.handoffPin && !listing.completed && (
                    <span className="font-mono text-body-sm tabular-nums text-light-on-surface bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1 rounded">
                      Donor PIN: {listing.handoffPin}
                    </span>
                  )}
                </div>
              </div>

              {listing.completed && listing.handoffConfirmation ? (
                <div className="bg-light-secondary-container/40 rounded p-3.5 flex flex-col gap-1 font-body text-body-sm text-light-on-secondary-container">
                  <p className="font-label text-label-md">
                    Confirmed via PIN · {listing.handoffConfirmation.actualWeightKg} kg received ({listing.handoffConfirmation.conditionRating}/5 condition)
                  </p>
                  <p>
                    {listing.handoffConfirmation.weightMatched
                      ? 'Actual weight matched the donor listing.'
                      : `Weight differed from posted ${listing.weightKg} kg.`}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <p className="font-label text-label-md text-light-on-surface">
                      Cold-chain handoff checklist
                    </p>
                    <span className="font-mono text-body-sm tabular-nums text-light-on-surface-variant">
                      {completedChecks} / {CHECKLIST_ITEMS.length}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {CHECKLIST_ITEMS.map((item) => (
                      <label
                        key={item.key}
                        className={`flex items-start gap-3 p-2.5 rounded border transition-colors cursor-pointer hover:bg-light-surface-container-low ${
                          checklist[item.key]
                            ? 'border-light-primary/40 bg-light-surface-container-low'
                            : 'border-light-outline-variant'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checklist[item.key]}
                          onChange={(e) => onUpdateChecklist(listing.id, item.key, e.target.checked)}
                          className="mt-1 h-4 w-4 accent-light-primary rounded shrink-0"
                        />
                        <span className="flex flex-col">
                          <span className="font-label text-label-md text-light-on-surface">{item.label}</span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">{item.detail}</span>
                        </span>
                      </label>
                    ))}
                  </div>

                  {/* PIN + Actual Weight + Rating Handoff Confirmation */}
                  <div className="pt-3 border-t border-light-outline-variant flex flex-col gap-3">
                    <p className="font-label text-label-md text-light-on-surface">
                      Confirm handoff (PIN &amp; weight received)
                    </p>
                    {pinError && (
                      <div className="p-2.5 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm">
                        {pinError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="font-body text-body-sm text-light-on-surface-variant">4-digit handoff PIN</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={enteredPin}
                          onChange={(e) => {
                            setEnteredPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                            setPinError(null);
                          }}
                          placeholder="Enter PIN"
                          className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-mono-md tracking-widest tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-body text-body-sm text-light-on-surface-variant">Actual weight received (kg)</span>
                        <input
                          type="number"
                          min="1"
                          step="0.5"
                          value={actualWeight}
                          onChange={(e) => setActualWeight(e.target.value)}
                          className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-mono-md tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Food condition rating</span>
                      <div className="flex items-center gap-1" role="group" aria-label="Condition rating">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            aria-label={`Rate ${star} out of 5`}
                            className="p-1 cursor-pointer"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                star <= rating
                                  ? 'fill-warning text-warning'
                                  : 'text-light-outline-variant'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* One-tap Report Fake / No-Show Panel */}
          {!listing.completed && (
            <div className="pt-2 border-t border-light-outline-variant">
              {reportOpen ? (
                <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-4 flex flex-col gap-3">
                  <p className="font-label text-label-md text-light-on-surface">
                    Report fake, misleading, or unsafe post
                  </p>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  >
                    {REPORT_REASONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                    placeholder="Optional note for moderators"
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReportOpen(false)}
                      className="px-3 py-1.5 rounded border border-light-outline-variant font-label text-label-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmitReport}
                      className="px-3.5 py-1.5 rounded bg-light-error text-light-on-error font-label text-label-sm hover:opacity-90 cursor-pointer"
                    >
                      Submit Report
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1.5 font-body text-body-sm text-light-on-surface-variant hover:text-light-error transition-colors cursor-pointer"
                >
                  <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Report fake or no-show
                    {listing.reports.length > 0 ? ` (${listing.reports.length} filed)` : ''}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        <footer className="px-6 py-4 border-t border-light-outline-variant bg-light-surface-container-lowest flex flex-wrap items-center justify-between gap-3">
          <div>
            {listing.createdByUser && !listing.completed && (
              <button
                type="button"
                onClick={() => {
                  onDeleteListing(listing.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-light-error font-label text-label-md hover:bg-light-error-container/50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Remove listing</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {listing.completed ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Done</span>
              </button>
            ) : listing.reserved ? (
              <>
                <button
                  type="button"
                  onClick={() => onToggleReserve(listing.id)}
                  className="px-4 py-2.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
                >
                  Release Reservation
                </button>
                <button
                  type="button"
                  onClick={handleConfirmComplete}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Verify PIN &amp; Complete</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
                >
                  Close
                </button>
                {!expired && !flagged && !pending && (
                  <button
                    type="button"
                    onClick={() => onToggleReserve(listing.id)}
                    className="px-6 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer"
                  >
                    Reserve Pickup
                  </button>
                )}
              </>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
