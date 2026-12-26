import { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  BadgeCheck,
  Ban,
  Trash2,
  Download,
  ExternalLink,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { DonorTrustRecord, SurplusListing } from '../types/network';
import { isListingExpired, normalizeDonorKey } from '../utils/integrity';
import { ResilientImage } from './ResilientImage';

interface AdminConsoleModalProps {
  open: boolean;
  adminEmail: string;
  listings: SurplusListing[];
  donorTrustMap: Record<string, DonorTrustRecord>;
  nowMs: number;
  onClose: () => void;
  onOpenListing: (listing: SurplusListing) => void;
  onApproveListing: (id: string) => void;
  onRejectListing: (id: string, suspendDonor: boolean) => void;
  onDeleteListing: (id: string) => void;
  onExportCsv: () => void;
}

type AdminTab = 'queue' | 'all' | 'completed';

export function AdminConsoleModal({
  open,
  adminEmail,
  listings,
  donorTrustMap,
  nowMs,
  onClose,
  onOpenListing,
  onApproveListing,
  onRejectListing,
  onDeleteListing,
  onExportCsv,
}: AdminConsoleModalProps) {
  const [tab, setTab] = useState<AdminTab>('queue');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const reviewQueue = listings.filter(
    (l) => l.moderationStatus === 'pending' || l.moderationStatus === 'flagged'
  );
  const approvedActive = listings.filter(
    (l) => l.moderationStatus === 'approved' && !l.completed
  );
  const completedListings = listings.filter((l) => l.completed);
  const totalRescuedKg = completedListings.reduce(
    (sum, l) => sum + (l.handoffConfirmation?.actualWeightKg ?? l.weightKg),
    0
  );

  const displayed =
    tab === 'queue'
      ? reviewQueue
      : tab === 'completed'
        ? completedListings
        : listings;

  const statusBadge = (item: SurplusListing) => {
    if (item.completed) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-[11px]">
          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
          Completed
        </span>
      );
    }
    if (item.moderationStatus === 'flagged') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-[11px]">
          <ShieldAlert className="w-3 h-3" aria-hidden="true" />
          Flagged ({item.reportCount ?? item.reports.length})
        </span>
      );
    }
    if (item.moderationStatus === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface font-label text-[11px]">
          <Clock className="w-3 h-3" aria-hidden="true" />
          Pending
        </span>
      );
    }
    if (item.moderationStatus === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-error-container/70 text-light-on-error-container font-label text-[11px]">
          <Ban className="w-3 h-3" aria-hidden="true" />
          Rejected
        </span>
      );
    }
    if (isListingExpired(item, nowMs)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-label text-[11px]">
          Expired
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-[11px]">
        <BadgeCheck className="w-3 h-3" aria-hidden="true" />
        Live
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-console-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter bg-light-surface-container-lowest border border-light-outline-variant rounded-lg w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <header className="px-6 py-5 border-b border-light-outline-variant flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1.5 font-label text-label-sm uppercase tracking-widest text-light-primary">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              Admin Console
            </span>
            <h2
              id="admin-console-title"
              className="font-headline text-headline-md text-light-on-surface"
            >
              Moderation &amp; Network Overview
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Signed in as verified moderator · {adminEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Console"
            className="inline-flex items-center justify-center w-10 h-10 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Summary Metrics */}
        <div className="px-6 py-4 bg-light-surface-container-low border-b border-light-outline-variant grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-3">
            <p className="font-body text-[12px] text-light-on-surface-variant">Total listings</p>
            <p className="font-headline text-headline-md tabular-nums text-light-on-surface">
              {listings.length}
            </p>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-3">
            <p className="font-body text-[12px] text-light-on-surface-variant">Needs review</p>
            <p className="font-headline text-headline-md tabular-nums text-light-primary">
              {reviewQueue.length}
            </p>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-3">
            <p className="font-body text-[12px] text-light-on-surface-variant">Live approved</p>
            <p className="font-headline text-headline-md tabular-nums text-light-on-surface">
              {approvedActive.length}
            </p>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-3">
            <p className="font-body text-[12px] text-light-on-surface-variant">Verified kg rescued</p>
            <p className="font-headline text-headline-md tabular-nums text-light-primary">
              {totalRescuedKg} kg
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60">
            {(
              [
                { id: 'queue', label: `Review Queue (${reviewQueue.length})` },
                { id: 'all', label: `All Listings (${listings.length})` },
                { id: 'completed', label: `Completed (${completedListings.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-1.5 rounded font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id
                    ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>

        {/* Listings Table / Cards */}
        <div className="flex-1 overflow-y-auto px-6 py-3 flex flex-col gap-3">
          {displayed.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-light-outline-variant rounded-lg flex flex-col items-center gap-2">
              <CheckCircle2 className="w-7 h-7 text-light-primary" aria-hidden="true" />
              <p className="font-title text-title-md text-light-on-surface">
                {tab === 'queue'
                  ? 'Review queue is all clear'
                  : tab === 'completed'
                    ? 'No completed pickups yet'
                    : 'No surplus listings yet'}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant max-w-sm">
                {tab === 'queue'
                  ? 'Pending posts from new donors and NGO-flagged listings will appear here for approval.'
                  : 'New posts synced from Firestore appear in real time.'}
              </p>
            </div>
          ) : (
            displayed.map((item) => {
              const trust =
                donorTrustMap[item.ownerUid || ''] ||
                donorTrustMap[item.donorKey || normalizeDonorKey(item.donorName)];
              return (
                <div
                  key={item.id}
                  className="border border-light-outline-variant rounded-lg bg-light-surface p-4 flex flex-col sm:flex-row gap-4 items-start"
                >
                  <ResilientImage
                    src={item.imageUrl}
                    alt={item.imageAlt}
                    fallbackLabel={item.title}
                    className="w-full sm:w-28 h-28 sm:h-24 object-cover rounded border border-light-outline-variant shrink-0"
                  />

                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {statusBadge(item)}
                      <span className="font-body text-[12px] text-light-on-surface-variant">
                        {item.category} · {item.weightKg} kg
                      </span>
                    </div>

                    <h3 className="font-title text-title-md text-light-on-surface truncate">
                      {item.title}
                    </h3>

                    <p className="font-body text-body-sm text-light-on-surface-variant flex flex-wrap items-center gap-x-1.5">
                      <span>{item.donorName}</span>
                      {trust?.verified && (
                        <BadgeCheck className="w-3.5 h-3.5 text-light-primary inline" aria-label="Verified donor" />
                      )}
                      {trust?.suspended && (
                        <span className="text-light-error font-label text-[11px]">· Donor paused</span>
                      )}
                      <span>· {item.address}</span>
                    </p>

                    {item.aiCheck && (
                      <p className="font-body text-[12px] text-light-on-surface-variant">
                        AI check: {item.aiCheck.approved ? 'Passed' : 'Flagged'} ({Math.round(item.aiCheck.confidence * 100)}%) — {item.aiCheck.summary}
                      </p>
                    )}

                    {item.reports.length > 0 && (
                      <div className="mt-1 p-2 rounded bg-light-error-container/50 text-light-on-error-container font-body text-[12px] flex flex-col gap-0.5">
                        {item.reports.map((rep) => (
                          <span key={rep.id}>
                            • {rep.reason}{rep.note ? ` — ${rep.note}` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      {item.moderationStatus !== 'approved' && !item.completed && (
                        <button
                          type="button"
                          onClick={() => onApproveListing(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
                        >
                          <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Approve &amp; Verify</span>
                        </button>
                      )}

                      {item.moderationStatus !== 'rejected' && !item.completed && (
                        <button
                          type="button"
                          onClick={() => onRejectListing(item.id, item.moderationStatus === 'flagged')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-error-container text-light-on-error-container font-label text-label-sm hover:brightness-95 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{item.moderationStatus === 'flagged' ? 'Pause Donor' : 'Reject'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenListing(item);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View Pass</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteListing(item.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-light-error font-label text-label-sm hover:bg-light-error-container/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
