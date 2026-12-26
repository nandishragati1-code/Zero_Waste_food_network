import { Package, Snowflake, Clock, Check, BadgeCheck, AlertTriangle } from 'lucide-react';
import { DonorTrustRecord, SurplusListing } from '../types/network';
import { formatTimeRemaining, isListingExpired } from '../utils/integrity';
import { ResilientImage } from './ResilientImage';

interface SurplusCardProps {
  listing: SurplusListing;
  donorTrust?: DonorTrustRecord;
  nowMs: number;
  onToggleReserve: (id: string) => void;
  onOpenDetails: (listing: SurplusListing) => void;
}

export function SurplusCard({
  listing,
  donorTrust,
  nowMs,
  onToggleReserve,
  onOpenDetails,
}: SurplusCardProps) {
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

  return (
    <article
      className={`bg-light-surface-container-lowest border rounded-lg overflow-hidden flex flex-col justify-between h-full transition-colors duration-state-change ${
        flagged
          ? 'border-light-error/60 opacity-90'
          : expired
            ? 'border-light-outline-variant opacity-75'
            : 'border-light-outline-variant hover:border-light-outline'
      }`}
    >
      <div className="flex flex-col flex-1">
        <button
          type="button"
          onClick={() => onOpenDetails(listing)}
          className="relative block w-full text-left overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary group cursor-pointer"
          aria-label={`View pickup details for ${listing.title}`}
        >
          <ResilientImage
            src={listing.imageUrl}
            alt={listing.imageAlt}
            fallbackLabel={listing.title}
            className="w-full h-48 object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
          <div className="absolute top-3 left-3">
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
          {listing.completed && (
            <div className="absolute top-3 right-3">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Picked up</span>
              </span>
            </div>
          )}
          {!listing.completed && (expired || flagged || pending) && (
            <div className="absolute top-3 right-3">
              <span
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-label text-label-sm ${
                  flagged
                    ? 'bg-light-error-container text-light-on-error-container'
                    : 'bg-light-surface-container-lowest/95 text-light-on-surface border border-light-outline-variant'
                }`}
              >
                {flagged && <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                <span>{flagged ? 'Paused' : pending ? 'In review' : 'Expired'}</span>
              </span>
            </div>
          )}
        </button>

        <div className="p-6 flex flex-col gap-gutter-sm flex-1">
          <header className="flex flex-col gap-1">
            <h3 className="font-title text-title-lg text-light-on-surface">
              <button
                type="button"
                onClick={() => onOpenDetails(listing)}
                className="text-left hover:text-light-primary transition-colors duration-state-change focus-visible:outline-none focus-visible:underline cursor-pointer"
              >
                {listing.title}
              </button>
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>{listing.donorName}</span>
              {donorTrust?.verified && (
                <BadgeCheck className="w-3.5 h-3.5 text-light-primary inline shrink-0" aria-label="Verified donor" />
              )}
              <span aria-hidden="true">·</span>
              <span>{listing.distanceKm.toFixed(1)} km away</span>
            </p>
            <p className="font-body text-[12px] text-light-on-surface-variant">
              {donorTrust && donorTrust.completedPickups > 0 ? (
                <>
                  {avgRating ? `${avgRating}/5` : 'New'} <span aria-hidden="true">·</span>{' '}
                  <span className="tabular-nums">{donorTrust.completedPickups} verified pickups</span>
                </>
              ) : (
                <span>New donor · 0 completed pickups</span>
              )}
              {!listing.completed && (
                <>
                  {' '}
                  <span aria-hidden="true">·</span>{' '}
                  <span className={expired ? 'text-light-error' : 'text-light-primary'}>
                    {formatTimeRemaining(listing.expiresAt, nowMs)}
                  </span>
                </>
              )}
            </p>
          </header>

          <p className="font-body text-body-md text-light-on-surface-variant">
            {listing.weightKg} kg <span aria-hidden="true">·</span> {listing.pickupWindow}
          </p>

          {listing.reserved && !listing.completed && (
            <p className="font-body text-body-sm text-light-primary mt-auto pt-1">
              Pass {listing.passCode} <span aria-hidden="true">·</span>{' '}
              <button
                type="button"
                onClick={() => onOpenDetails(listing)}
                className="font-label underline underline-offset-2 hover:opacity-80 cursor-pointer"
              >
                Open pass &amp; PIN
              </button>
            </p>
          )}
        </div>
      </div>

      <footer className="px-6 py-4 border-t border-light-outline-variant flex items-center justify-between gap-gutter-md">
        <span className="font-mono text-mono-md tabular-nums text-light-primary whitespace-nowrap">
          ~{listing.portions} portions
        </span>

        {listing.completed ? (
          <button
            type="button"
            onClick={() => onOpenDetails(listing)}
            className="px-4 py-2 rounded bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Receipt
          </button>
        ) : expired || flagged || pending ? (
          <button
            type="button"
            onClick={() => onOpenDetails(listing)}
            className="px-4 py-2 rounded border border-light-outline-variant text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Details
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onToggleReserve(listing.id)}
            aria-pressed={listing.reserved}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary whitespace-nowrap shrink-0 cursor-pointer ${
              listing.reserved
                ? 'bg-light-secondary-container text-light-on-secondary-container hover:brightness-95'
                : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
            }`}
          >
            {listing.reserved ? 'Pickup Reserved' : 'Reserve Pickup'}
          </button>
        )}
      </footer>
    </article>
  );
}
