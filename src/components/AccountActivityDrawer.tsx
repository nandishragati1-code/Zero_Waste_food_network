import { useEffect, useState } from 'react';
import {
  X,
  Download,
  LogOut,
  CheckCircle2,
  Clock,
  PlusCircle,
  ShieldAlert,
  BadgeCheck,
  Ban,
} from 'lucide-react';
import { SurplusListing, UserProfile } from '../types/network';

interface AccountActivityDrawerProps {
  open: boolean;
  user: UserProfile | null;
  isAdmin?: boolean;
  listings: SurplusListing[];
  onClose: () => void;
  onOpenListing: (listing: SurplusListing) => void;
  onOpenPostSurplus: () => void;
  onApproveListing: (id: string) => void;
  onRejectListing: (id: string, suspendDonor: boolean) => void;
  onSignOut: () => void;
  onExportCsv: () => void;
}

export function AccountActivityDrawer({
  open,
  user,
  isAdmin = false,
  listings,
  onClose,
  onOpenListing,
  onOpenPostSurplus,
  onApproveListing,
  onRejectListing,
  onSignOut,
  onExportCsv,
}: AccountActivityDrawerProps) {
  const [tab, setTab] = useState<'activity' | 'moderation'>('activity');

  useEffect(() => {
    if (open && isAdmin) {
      setTab('moderation');
    }
  }, [open, isAdmin]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const reservedListings = listings.filter((l) => l.reserved);
  const postedListings = listings.filter((l) => l.createdByUser);
  const reviewQueue = listings.filter(
    (l) => l.moderationStatus === 'pending' || l.moderationStatus === 'flagged'
  );
  const totalRescuedBySession = reservedListings
    .filter((l) => l.completed)
    .reduce((sum, l) => sum + (l.handoffConfirmation?.actualWeightKg ?? l.weightKg), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter bg-light-surface-container-lowest border-l border-light-outline-variant w-full max-w-md h-full flex flex-col">
        <header className="px-6 py-5 border-b border-light-outline-variant flex items-start justify-between gap-4">
          <div>
            <p className="font-label text-label-sm uppercase tracking-widest text-light-primary">
              {isAdmin
                ? 'Admin Moderator Workspace'
                : user
                  ? user.role === 'donor'
                    ? 'Donor Workspace'
                    : 'NGO Partner Workspace'
                  : 'Network Hub'}
            </p>
            <h2
              id="activity-drawer-title"
              className="font-headline text-headline-md text-light-on-surface mt-0.5"
            >
              {user ? user.organization : 'Pickups & Review Queue'}
            </h2>
            {user && (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {user.contactName} <span aria-hidden="true">·</span> {user.email}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity panel"
            className="inline-flex items-center justify-center w-10 h-10 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Drawer Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60">
            <button
              type="button"
              onClick={() => setTab('activity')}
              className={`py-2 px-3 rounded text-label-md font-label transition-colors cursor-pointer ${
                tab === 'activity'
                  ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              My Activity
            </button>
            <button
              type="button"
              onClick={() => setTab('moderation')}
              className={`py-2 px-3 rounded text-label-md font-label transition-colors cursor-pointer ${
                tab === 'moderation'
                  ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Review Queue {reviewQueue.length > 0 ? `(${reviewQueue.length})` : ''}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-6">
          {tab === 'activity' ? (
            <>
              <div className="grid grid-cols-2 gap-3 pb-5 border-b border-light-outline-variant">
                <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-3.5">
                  <p className="font-body text-body-sm text-light-on-surface-variant">Reserved crates</p>
                  <p className="font-headline text-headline-md tabular-nums text-light-primary">
                    {reservedListings.filter((l) => !l.completed).length}
                  </p>
                </div>
                <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-3.5">
                  <p className="font-body text-body-sm text-light-on-surface-variant">Verified weight</p>
                  <p className="font-headline text-headline-md tabular-nums text-light-primary">
                    {totalRescuedBySession} kg
                  </p>
                </div>
              </div>

              <section className="flex flex-col gap-3">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Reserved pickups &amp; handoff PINs
                </h3>
                {reservedListings.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant py-2">
                    No pickups reserved yet. Reserve any active listing to generate a loading-bay pass and 4-digit handoff PIN.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {reservedListings.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenListing(item);
                        }}
                        className="w-full text-left p-3.5 rounded border border-light-outline-variant bg-light-surface hover:border-light-primary transition-colors flex items-start justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="font-title text-title-md text-light-on-surface truncate">
                            {item.title}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {item.donorName} <span aria-hidden="true">·</span> {item.weightKg} kg
                          </span>
                          <span className="font-mono text-[12px] text-light-primary mt-0.5">
                            {item.passCode} · {item.completed ? 'Verified' : `PIN ${item.handoffPin}`}
                          </span>
                        </div>
                        {item.completed ? (
                          <CheckCircle2 className="w-5 h-5 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <Clock className="w-5 h-5 text-light-secondary shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-title text-title-md text-light-on-surface">
                    Donations you posted
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPostSurplus();
                    }}
                    className="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Post new</span>
                  </button>
                </div>
                {postedListings.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant py-2">
                    No surplus listings posted in this session yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {postedListings.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenListing(item);
                        }}
                        className="w-full text-left p-3.5 rounded border border-light-outline-variant bg-light-surface hover:border-light-primary transition-colors flex flex-col gap-0.5 cursor-pointer"
                      >
                        <span className="font-title text-title-md text-light-on-surface">{item.title}</span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {item.weightKg} kg ·{' '}
                          {item.moderationStatus === 'pending'
                            ? 'Awaiting review'
                            : item.moderationStatus === 'flagged'
                              ? 'Paused (reported)'
                              : item.completed
                                ? 'Picked up'
                                : item.reserved
                                  ? 'Reserved'
                                  : 'Live'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="flex flex-col gap-4">
              <div className="p-3.5 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isAdmin
                    ? 'You are signed in as Admin. Approve new donor posts, verify donors, or reject and pause flagged listings here.'
                    : 'New unverified donor posts and flagged listings appear here for admin review. Sign in with the admin Google account to moderate.'}
                </span>
              </div>

              {reviewQueue.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-4 text-center">
                  All clear — no posts awaiting moderation review.
                </p>
              ) : (
                reviewQueue.map((item) => (
                  <div
                    key={item.id}
                    className="border border-light-outline-variant rounded-lg overflow-hidden bg-light-surface flex flex-col"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.imageAlt}
                      className="w-full h-36 object-cover"
                    />
                    <div className="p-4 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-label text-label-sm uppercase tracking-wider text-light-primary">
                            {item.moderationStatus === 'flagged'
                              ? `Flagged · ${item.reportCount ?? item.reports.length} report(s)`
                              : 'New donor · Pending approval'}
                          </p>
                          <h4 className="font-title text-title-md text-light-on-surface">
                            {item.title}
                          </h4>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {item.donorName} · {item.weightKg} kg
                          </p>
                        </div>
                      </div>

                      {item.aiCheck && (
                        <p className="font-body text-[12px] text-light-on-surface-variant">
                          AI check: {item.aiCheck.summary}
                        </p>
                      )}

                      {item.reports.length > 0 && (
                        <div className="p-2.5 rounded bg-light-error-container/50 text-light-on-error-container font-body text-[12px] flex flex-col gap-1">
                          {item.reports.map((rep) => (
                            <span key={rep.id}>
                              • {rep.reason}
                              {rep.note ? ` — ${rep.note}` : ''}
                            </span>
                          ))}
                        </div>
                      )}

                      {isAdmin && (
                        <div className="flex items-center gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => onApproveListing(item.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
                          >
                            <BadgeCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>Approve &amp; Verify</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRejectListing(item.id, item.moderationStatus === 'flagged')}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-light-error-container text-light-on-error-container font-label text-label-sm hover:brightness-95 cursor-pointer"
                          >
                            <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{item.moderationStatus === 'flagged' ? 'Pause Donor' : 'Reject'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}
        </div>

        <footer className="px-6 py-4 border-t border-light-outline-variant flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onExportCsv}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Download Impact Log (CSV)</span>
          </button>
          {user && (
            <button
              type="button"
              onClick={() => {
                onSignOut();
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
