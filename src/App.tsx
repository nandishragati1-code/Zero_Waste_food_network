import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PlusCircle,
  Store,
  HandHeart,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Thermometer,
  X,
} from 'lucide-react';
import {
  AuthModalMode,
  ColdChainChecklist,
  DonorTrustRecord,
  InfoDocKey,
  SurplusCategory,
  SurplusListing,
  ToastMessage,
  UserProfile,
} from './types/network';
import {
  COMMUNITY_KITCHEN_IMAGE_URL,
  HERO_IMAGE_URL,
  INITIAL_DONOR_TRUST,
} from './data/seedData';
import {
  isListingExpired,
  normalizeDonorKey,
} from './utils/integrity';
import { useFirebase } from './context/FirebaseContext';
import {
  approveCloudListing,
  completeCloudPickup,
  createCloudListing,
  deleteCloudListing,
  fetchDonorTrustRecord,
  fetchListingPhoto,
  fetchListingReports,
  fetchPrivateHandoff,
  rejectCloudListing,
  reportCloudListing,
  subscribeAdminAllListings,
  subscribeOwnerListings,
  subscribePublicApprovedListings,
  subscribeReservedListings,
  toggleCloudReserve,
  updateCloudChecklist,
} from './lib/firestoreService';
import { Header } from './components/Header';
import { SurplusCard } from './components/SurplusCard';
import { Footer } from './components/Footer';
import { ResilientImage } from './components/ResilientImage';
import { PostSurplusModal } from './components/PostSurplusModal';
import { PickupPassModal } from './components/PickupPassModal';
import { AuthOnboardingModal } from './components/AuthOnboardingModal';
import { AccountActivityDrawer } from './components/AccountActivityDrawer';
import { AdminConsoleModal } from './components/AdminConsoleModal';
import { InfoDialog } from './components/InfoDialog';

type FilterOption = 'all' | SurplusCategory;

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      return err.message;
    }
  }
  return 'Could not complete this cloud action. Please try again.';
}

export default function App() {
  const { authReady, firebaseUser, profile, isAdmin, signOutUser } = useFirebase();

  const [cloudListingsMap, setCloudListingsMap] = useState<{
    publicList: SurplusListing[];
    ownerList: SurplusListing[];
    reservedList: SurplusListing[];
    adminList: SurplusListing[];
  }>({
    publicList: [],
    ownerList: [],
    reservedList: [],
    adminList: [],
  });
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [privateSecrets, setPrivateSecrets] = useState<
    Record<string, { contactName: string; contactPhone: string; handoffPin: string }>
  >({});
  const [reportsByListing, setReportsByListing] = useState<
    Record<string, SurplusListing['reports']>
  >({});
  const [donorTrustMap, setDonorTrustMap] = useState<Record<string, DonorTrustRecord>>(
    INITIAL_DONOR_TRUST
  );

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [filter, setFilter] = useState<FilterOption>('all');
  const [showExpired, setShowExpired] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [authModalState, setAuthModalState] = useState<{ open: boolean; mode: AuthModalMode }>({
    open: false,
    mode: 'signin',
  });
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false);
  const [adminConsoleOpen, setAdminConsoleOpen] = useState(false);
  const [infoDocKey, setInfoDocKey] = useState<InfoDocKey | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('zwfn_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('zwfn_theme', theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const fetchedPhotosRef = useRef<Set<string>>(new Set());
  const fetchedTrustRef = useRef<Set<string>>(new Set());
  const fetchedReportsRef = useRef<Set<string>>(new Set());

  const user: UserProfile | null = useMemo(() => {
    if (profile) return profile;
    if (firebaseUser) {
      return {
        uid: firebaseUser.uid,
        role: 'donor',
        organization: firebaseUser.displayName || 'Community Partner',
        contactName: firebaseUser.displayName || 'Partner Contact',
        email: firebaseUser.email || '',
        joinedAt: new Date().toISOString(),
      };
    }
    return null;
  }, [profile, firebaseUser]);

  const showToast = (
    message: string,
    tone: ToastMessage['tone'] = 'success',
    actionLabel?: string,
    onAction?: () => void
  ) => {
    setToast({
      id: String(Date.now()),
      message,
      tone,
      actionLabel,
      onAction,
    });
  };

  useEffect(() => {
    try {
      window.localStorage.removeItem('zwfn_state_v1');
      window.localStorage.removeItem('zwfn_state_v2');
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Real-time Firestore subscriptions gated on auth readiness
  useEffect(() => {
    if (!authReady) return;
    const unsubs: (() => void)[] = [];

    if (isAdmin) {
      unsubs.push(
        subscribeAdminAllListings((items) => {
          setCloudListingsMap((prev) => ({ ...prev, adminList: items }));
        })
      );
    } else {
      unsubs.push(
        subscribePublicApprovedListings((items) => {
          setCloudListingsMap((prev) => ({ ...prev, publicList: items }));
        })
      );

      if (firebaseUser?.uid) {
        const uid = firebaseUser.uid;
        unsubs.push(
          subscribeOwnerListings(uid, (items) => {
            setCloudListingsMap((prev) => ({ ...prev, ownerList: items }));
          })
        );
        unsubs.push(
          subscribeReservedListings(uid, (items) => {
            setCloudListingsMap((prev) => ({ ...prev, reservedList: items }));
          })
        );
      } else {
        setCloudListingsMap((prev) => ({ ...prev, ownerList: [], reservedList: [] }));
      }
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser?.uid, isAdmin]);

  // Merge active cloud listings cleanly by ID
  const cloudListings = useMemo(() => {
    const merged = new Map<string, SurplusListing>();
    const sourceGroups = isAdmin
      ? [cloudListingsMap.adminList]
      : [
          cloudListingsMap.publicList,
          cloudListingsMap.ownerList,
          cloudListingsMap.reservedList,
        ];

    for (const group of sourceGroups) {
      for (const item of group) {
        const hydratedPhoto = photoUrls[item.id] || item.imageUrl;
        const secret = privateSecrets[item.id];
        const fetchedReports = reportsByListing[item.id];
        merged.set(item.id, {
          ...item,
          imageUrl: hydratedPhoto,
          contactName: secret?.contactName || item.contactName,
          contactPhone: secret?.contactPhone || item.contactPhone,
          handoffPin: secret?.handoffPin || item.handoffPin,
          reports: fetchedReports || item.reports,
        });
      }
    }

    return Array.from(merged.values()).sort((a, b) =>
      b.photoCapturedAt.localeCompare(a.photoCapturedAt)
    );
  }, [cloudListingsMap, isAdmin, photoUrls, privateSecrets, reportsByListing]);

  const listings = cloudListings;

  // Lazy-load write-once photos for cloud listings that have hasPhotoDoc: true
  useEffect(() => {
    for (const item of cloudListings) {
      if (item.hasPhotoDoc && !item.imageUrl && !fetchedPhotosRef.current.has(item.id)) {
        fetchedPhotosRef.current.add(item.id);
        void fetchListingPhoto(item.id).then((url) => {
          if (url) {
            setPhotoUrls((prev) => ({ ...prev, [item.id]: url }));
          }
        });
      }
    }
  }, [cloudListings]);

  // Hydrate donor trust scorecards for cloud listing owners
  useEffect(() => {
    for (const item of cloudListings) {
      if (item.ownerUid && !fetchedTrustRef.current.has(item.ownerUid)) {
        const ownerUid = item.ownerUid;
        fetchedTrustRef.current.add(ownerUid);
        void fetchDonorTrustRecord(ownerUid).then((rec) => {
          if (rec) {
            setDonorTrustMap((prev) => ({
              ...prev,
              [normalizeDonorKey(item.donorName)]: rec,
              [ownerUid]: rec,
            }));
          }
        });
      }
    }
  }, [cloudListings]);

  // Hydrate reports for flagged or reported listings when Admin Console opens
  useEffect(() => {
    if (!adminConsoleOpen || !isAdmin) return;
    for (const item of cloudListings) {
      const hasReportSignal =
        item.moderationStatus === 'flagged' || (item.reportCount ?? 0) > 0;
      if (hasReportSignal && !fetchedReportsRef.current.has(item.id)) {
        fetchedReportsRef.current.add(item.id);
        void fetchListingReports(item.id).then((reps) => {
          setReportsByListing((prev) => ({ ...prev, [item.id]: reps }));
        });
      }
    }
  }, [adminConsoleOpen, isAdmin, cloudListings]);

  // Load private handoff secrets & reports when viewing a cloud listing modal
  useEffect(() => {
    if (!selectedListingId) return;
    const target = cloudListings.find((l) => l.id === selectedListingId);
    if (!target || !firebaseUser) return;

    const canSeeSecret =
      isAdmin ||
      target.ownerUid === firebaseUser.uid ||
      target.reservedByUid === firebaseUser.uid;
    if (canSeeSecret) {
      void fetchPrivateHandoff(target.id).then((secret) => {
        if (secret) {
          setPrivateSecrets((prev) => ({ ...prev, [target.id]: secret }));
        }
      });
    }

    if (isAdmin || target.ownerUid === firebaseUser.uid) {
      void fetchListingReports(target.id).then((reps) => {
        setReportsByListing((prev) => ({ ...prev, [target.id]: reps }));
      });
    }
  }, [selectedListingId, firebaseUser, isAdmin, cloudListings]);

  const requireSignedIn = (actionLabel: string): boolean => {
    if (!firebaseUser) {
      setAuthModalState({ open: true, mode: 'signin' });
      showToast(`Sign in with Google to ${actionLabel}.`, 'info');
      return false;
    }
    return true;
  };

  const navigateToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const reviewQueueCount = useMemo(
    () =>
      listings.filter(
        (item) => item.moderationStatus === 'pending' || item.moderationStatus === 'flagged'
      ).length,
    [listings]
  );

  const expiredCount = useMemo(
    () =>
      listings.filter(
        (item) => item.moderationStatus !== 'rejected' && isListingExpired(item, nowMs)
      ).length,
    [listings, nowMs]
  );

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      if (item.moderationStatus === 'rejected') return false;
      if (!showExpired && !item.completed && isListingExpired(item, nowMs)) return false;
      if (filter !== 'all' && item.category !== filter) return false;
      return true;
    });
  }, [listings, filter, showExpired, nowMs]);

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) ?? null,
    [listings, selectedListingId]
  );

  const completedKgAdded = useMemo(
    () =>
      listings
        .filter((l) => l.completed)
        .reduce((sum, l) => sum + (l.handoffConfirmation?.actualWeightKg ?? l.weightKg), 0),
    [listings]
  );

  const reservedCount = useMemo(
    () => listings.filter((l) => l.reserved && !l.completed).length,
    [listings]
  );

  const totalRescuedKg = completedKgAdded;
  const totalDonors = useMemo(
    () => new Set(listings.map((l) => l.ownerUid || l.donorKey).filter(Boolean)).size,
    [listings]
  );
  const totalNgos = useMemo(
    () => new Set(listings.map((l) => l.reservedByUid).filter(Boolean)).size,
    [listings]
  );
  const avgMatchMinutes = useMemo(() => {
    const matched = listings.filter((l) => l.reservedAt && l.photoCapturedAt);
    if (matched.length === 0) return null;
    const totalMins = matched.reduce((sum, l) => {
      const diff = (Date.parse(l.reservedAt!) - Date.parse(l.photoCapturedAt)) / 60000;
      return sum + Math.max(1, Number.isFinite(diff) ? diff : 1);
    }, 0);
    return Math.round(totalMins / matched.length);
  }, [listings]);

  const handleOpenPostModal = () => {
    if (!requireSignedIn('post surplus food')) return;
    setPostModalOpen(true);
  };

  const handleToggleReserve = (id: string) => {
    const target = listings.find((l) => l.id === id);
    if (!target || target.completed) return;

    if (!target.reserved) {
      if (isListingExpired(target, nowMs)) {
        showToast('This pickup window has expired and can no longer be reserved.', 'info');
        return;
      }
      if (target.moderationStatus !== 'approved') {
        showToast('Only approved listings can be reserved for pickup.', 'info');
        return;
      }
    }

    if (!requireSignedIn('reserve a pickup')) return;
    void toggleCloudReserve(target, user?.organization || 'Verified NGO Partner')
      .then((res) => {
        if (res.reserved && res.handoffPin) {
          setPrivateSecrets((prev) => ({
            ...prev,
            [id]: {
              contactName: prev[id]?.contactName || target.contactName,
              contactPhone: prev[id]?.contactPhone || target.contactPhone,
              handoffPin: res.handoffPin!,
            },
          }));
          showToast(
            `Pickup reserved (${res.passCode} · PIN ${res.handoffPin}).`,
            'success',
            'View Pass',
            () => setSelectedListingId(id)
          );
        } else {
          showToast(`Reservation released for ${target.title}.`, 'info');
        }
      })
      .catch((err) => showToast(formatErrorMessage(err), 'warning'));
  };

  const handleUpdateChecklist = (
    id: string,
    key: keyof ColdChainChecklist,
    value: boolean
  ) => {
    const target = listings.find((l) => l.id === id);
    if (!target) return;
    const nextChecklist: ColdChainChecklist = {
      ...(target.checklist ?? {
        tempVerified: false,
        sealsInspected: false,
        weightConfirmed: false,
        receiptSigned: false,
      }),
      [key]: value,
    };

    void updateCloudChecklist(id, nextChecklist).catch((err) =>
      showToast(formatErrorMessage(err), 'warning')
    );
  };

  const handleCompletePickup = (
    id: string,
    actualWeightKg: number,
    rating: number,
    enteredPin: string
  ): boolean => {
    const target = listings.find((l) => l.id === id);
    if (!target || target.completed) return false;

    const expectedPin = (privateSecrets[id]?.handoffPin || target.handoffPin || '').trim();
    if (!expectedPin || enteredPin.trim() !== expectedPin) {
      return false;
    }

    void completeCloudPickup(
      target,
      actualWeightKg,
      rating,
      enteredPin,
      user?.organization || 'Verified NGO Partner'
    )
      .then((ok) => {
        if (ok) {
          showToast(
            `Verified handoff synced: +${actualWeightKg} kg logged (${rating}/5 rating).`,
            'success'
          );
          if (target.ownerUid) {
            fetchedTrustRef.current.delete(target.ownerUid);
          }
        }
      })
      .catch((err) => showToast(formatErrorMessage(err), 'warning'));

    return true;
  };

  const handleReportListing = (id: string, reason: string, note: string) => {
    const target = listings.find((l) => l.id === id);
    if (!target) return;
    if (!requireSignedIn('report a listing')) return;

    void reportCloudListing(
      target,
      reason,
      note,
      user?.organization || 'Community Member'
    )
      .then((res) => {
        if (res.flagged) {
          showToast(
            `"${target.title}" reached ${res.nextCount} reports and was paused for review.`,
            'info',
            'Review Queue',
            () => (isAdmin ? setAdminConsoleOpen(true) : setActivityDrawerOpen(true))
          );
        } else {
          showToast(`Report submitted for "${target.title}".`, 'info');
        }
      })
      .catch((err) => showToast(formatErrorMessage(err), 'warning'));
  };

  const handleApproveListing = (id: string) => {
    const target = listings.find((l) => l.id === id);
    if (!target) return;
    if (!isAdmin) {
      showToast('Only moderators can approve pending listings.', 'warning');
      return;
    }
    void approveCloudListing(target)
      .then(() => {
        showToast(`Approved "${target.title}" and verified ${target.donorName}.`, 'success');
        if (target.ownerUid) fetchedTrustRef.current.delete(target.ownerUid);
      })
      .catch((err) => showToast(formatErrorMessage(err), 'warning'));
  };

  const handleRejectListing = (id: string, suspendDonor: boolean) => {
    const target = listings.find((l) => l.id === id);
    if (!target) return;
    if (!isAdmin) {
      showToast('Only moderators can reject or suspend listings.', 'warning');
      return;
    }
    void rejectCloudListing(target, suspendDonor)
      .then(() => {
        showToast(
          suspendDonor
            ? `Rejected "${target.title}" and paused ${target.donorName}.`
            : `Rejected "${target.title}" from the live board.`,
          'info'
        );
        if (target.ownerUid) fetchedTrustRef.current.delete(target.ownerUid);
      })
      .catch((err) => showToast(formatErrorMessage(err), 'warning'));
  };

  const handleAddListing = (newListing: SurplusListing) => {
    if (!requireSignedIn('publish a live listing')) return;

    void createCloudListing(newListing, isAdmin)
      .then((saved) => {
        if (filter !== 'all' && filter !== saved.category) {
          setFilter('all');
        }
        if (saved.handoffPin) {
          setPrivateSecrets((prev) => ({
            ...prev,
            [saved.id]: {
              contactName: saved.contactName,
              contactPhone: saved.contactPhone,
              handoffPin: saved.handoffPin!,
            },
          }));
        }
        if (saved.moderationStatus === 'pending') {
          showToast(
            `Synced "${saved.title}" to the Review Queue (new donor check).`,
            'info',
            'Open Queue',
            () => (isAdmin ? setAdminConsoleOpen(true) : setActivityDrawerOpen(true))
          );
        } else {
          showToast(
            `Published "${saved.title}" (${saved.weightKg} kg) live to the cloud board.`,
            'success',
            'View Board',
            () => navigateToSection('surplus-board')
          );
        }
        navigateToSection('surplus-board');
      })
      .catch((err) => showToast(formatErrorMessage(err), 'warning'));
  };

  const handleDeleteListing = (id: string) => {
    const target = listings.find((l) => l.id === id);
    if (!target) return;
    void deleteCloudListing(target)
      .then(() => showToast('Surplus listing removed.', 'info'))
      .catch((err) => showToast(formatErrorMessage(err), 'warning'));
  };

  const handleAuthComplete = (savedProfile: UserProfile, isNewJoin: boolean) => {
    showToast(
      isNewJoin
        ? `Welcome, ${savedProfile.organization}. Your profile is synced to the cloud.`
        : `Updated profile for ${savedProfile.organization}.`,
      'success'
    );
  };

  const handleSignOut = () => {
    void signOutUser().then(() => {
      showToast('You have signed out.', 'info');
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'Pass Code',
      'Listing Title',
      'Donor',
      'Category',
      'Listed Weight (kg)',
      'Actual Weight (kg)',
      'Portions',
      'Pickup Window',
      'Status',
      'Moderation',
      'Reports',
      'Verified Handoff',
    ];
    const toRow = (l: SurplusListing) => [
      l.passCode || '-',
      `"${l.title.replace(/"/g, '""')}"`,
      `"${l.donorName.replace(/"/g, '""')}"`,
      l.category,
      String(l.weightKg),
      l.handoffConfirmation ? String(l.handoffConfirmation.actualWeightKg) : '-',
      String(l.portions),
      `"${l.pickupWindow.replace(/"/g, '""')}"`,
      l.completed ? 'Completed' : l.reserved ? 'Reserved' : 'Available',
      l.moderationStatus,
      String(l.reportCount ?? l.reports?.length ?? 0),
      l.handoffConfirmation ? `Yes (${l.handoffConfirmation.conditionRating}/5)` : 'No',
    ];
    const csvSource = [headers.join(','), ...listings.map((l) => toRow(l).join(','))].join('\n');

    const blob = new Blob([csvSource], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'zero-waste-food-network-impact-log.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Impact log CSV downloaded.', 'success');
  };

  const filterOptions: { id: FilterOption; label: string }[] = [
    { id: 'all', label: 'All Surplus' },
    { id: 'bakery', label: 'Bakery & Dry' },
    { id: 'produce', label: 'Fresh Produce' },
    { id: 'prepared', label: 'Prepared Meals' },
  ];

  return (
    <div id="top" className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <Header
        user={user}
        reservedCount={reservedCount}
        reviewCount={isAdmin ? reviewQueueCount : 0}
        isAdmin={isAdmin}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenAuth={(mode) => setAuthModalState({ open: true, mode })}
        onOpenActivity={() => setActivityDrawerOpen(true)}
        onOpenAdminConsole={() => setAdminConsoleOpen(true)}
        onNavigateSection={navigateToSection}
      />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-[#181D19]">
          <ResilientImage
            src={HERO_IMAGE_URL}
            alt="Food donor handing a wooden crate of fresh carrots, kale, and tomatoes to a community partner"
            fallbackLabel="Surplus food rescue handoff"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-black/88 via-black/72 to-black/35"
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-page-margin py-20 lg:py-28">
            <div className="max-w-3xl flex flex-col gap-gutter-lg">
              <span className="font-label text-label-sm uppercase tracking-widest text-[#86D89C]">
                LESS WASTE. MORE COMMUNITY.
              </span>

              <h1 className="font-display text-display-lg-mobile md:text-display-lg text-white text-balance">
                Zero Waste Food Network
              </h1>

              <p className="font-body text-body-lg text-[#EEF2EB] max-w-prose text-pretty">
                Good food belongs on plates, not in bins. Connect local donors with verified NGOs to share surplus food and make every portion count.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-gutter-md">
                <button
                  type="button"
                  onClick={handleOpenPostModal}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-primary focus-visible:ring-offset-2 whitespace-nowrap cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Post Surplus Food</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateToSection('surplus-board')}
                  className="inline-flex items-center justify-center px-6 py-3 rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-primary whitespace-nowrap cursor-pointer"
                >
                  Claim Food as NGO
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Network Pulse Metrics Strip */}
        <section
          aria-label="Network impact metrics"
          className="bg-light-surface-container-lowest border-b border-light-outline-variant"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-page-margin py-gutter-xl grid grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-headline text-headline-lg tabular-nums text-light-primary">
                {totalRescuedKg.toLocaleString()} kg
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Surplus food rescued this month
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-headline text-headline-lg tabular-nums text-light-primary">
                {totalDonors.toLocaleString()}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Active bakeries, grocers &amp; kitchens
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-headline text-headline-lg tabular-nums text-light-primary">
                {totalNgos.toLocaleString()}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Verified NGO &amp; shelter partners
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-headline text-headline-lg tabular-nums text-light-primary">
                {avgMatchMinutes === null ? '—' : `${avgMatchMinutes} min`}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Average donor-to-NGO match time
              </span>
            </div>
          </div>
        </section>

        {/* Live Surplus Board Preview */}
        <section id="surplus-board" className="py-section scroll-mt-20">
          <div className="max-w-7xl mx-auto px-5 sm:px-page-margin flex flex-col gap-gutter-xl">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-sm uppercase tracking-widest text-light-primary">
                  LIVE SURPLUS BOARD
                </span>
                <h2 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface text-balance">
                  Available for NGO pickup today
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant max-w-prose text-pretty">
                  Live surplus synced across devices from verified local donors. Reserve crates before the pickup window closes.
                </p>
              </div>

              {/* Filter Chips */}
              <div
                className="flex flex-wrap items-center gap-gutter-sm"
                role="group"
                aria-label="Filter surplus by category"
              >
                {filterOptions.map((option) => {
                  const isActive = filter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setFilter(option.id)}
                      className={`inline-flex items-center px-4 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}

                {expiredCount > 0 && (
                  <button
                    type="button"
                    aria-pressed={showExpired}
                    onClick={() => setShowExpired((prev) => !prev)}
                    className={`inline-flex items-center px-3.5 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer ${
                      showExpired
                        ? 'bg-light-inverse-surface text-light-inverse-on-surface'
                        : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    {showExpired ? 'Hide expired' : `Expired (${expiredCount})`}
                  </button>
                )}

                {isAdmin && reviewQueueCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setAdminConsoleOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-md transition-colors hover:brightness-95 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Review queue ({reviewQueueCount})</span>
                  </button>
                )}
              </div>
            </div>

            {filteredListings.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-12 text-center flex flex-col items-center gap-3">
                <p className="font-headline text-headline-md text-light-on-surface">
                  {listings.length === 0
                    ? 'No surplus food posted yet'
                    : 'No surplus crates in this category right now'}
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
                  {listings.length === 0
                    ? 'Sign in with Google and post the first live surplus crate with a camera photo to get started.'
                    : 'Switch back to All Surplus or post a new donation if your kitchen has crates ready for pickup.'}
                </p>
                {listings.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenPostModal}
                    className="mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Post Surplus Food</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setFilter('all');
                      setShowExpired(false);
                    }}
                    className="mt-1 px-5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
                  >
                    Show All Surplus
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
                {filteredListings.map((listing) => {
                  const donorKey = listing.ownerUid || listing.donorKey || normalizeDonorKey(listing.donorName);
                  return (
                    <SurplusCard
                      key={listing.id}
                      listing={listing}
                      donorTrust={donorTrustMap[donorKey] || donorTrustMap[listing.donorKey]}
                      nowMs={nowMs}
                      onToggleReserve={handleToggleReserve}
                      onOpenDetails={(item) => setSelectedListingId(item.id)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Two-Sided Network: Donors & NGOs */}
        <section
          id="how-it-works"
          className="bg-light-surface-container-low border-y border-light-outline-variant py-section scroll-mt-20"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-page-margin flex flex-col gap-gutter-xl">
            <div className="flex flex-col gap-gutter-sm max-w-2xl">
              <span className="font-label text-label-sm uppercase tracking-widest text-light-primary">
                ONE INTEGRATED PLATFORM
              </span>
              <h2 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface text-balance">
                Built for donors who give and NGOs who distribute
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-xl items-stretch">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-8 flex flex-col justify-between gap-gutter-lg h-full">
                <div className="flex flex-col gap-gutter-lg">
                  <header className="flex items-start justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm uppercase tracking-widest text-light-primary">
                        FOR FOOD DONORS
                      </span>
                      <h3 className="font-headline text-headline-md text-light-on-surface">
                        Post surplus in under 60 seconds
                      </h3>
                    </div>
                    <Store className="w-8 h-8 text-light-primary shrink-0" aria-hidden="true" />
                  </header>

                  <ol className="flex flex-col gap-gutter-md">
                    <li className="flex items-start gap-gutter-md">
                      <CheckCircle2 className="w-5 h-5 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface">
                          Log weight &amp; live photo proof
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          Capture a timestamped live photo with GPS and clear pickup window.
                        </span>
                      </div>
                    </li>
                    <li className="flex items-start gap-gutter-md">
                      <CheckCircle2 className="w-5 h-5 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface">
                          Matched with verified NGOs
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          Nearby shelters and food banks sync live and reserve crates instantly.
                        </span>
                      </div>
                    </li>
                    <li className="flex items-start gap-gutter-md">
                      <CheckCircle2 className="w-5 h-5 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface">
                          PIN-verified handoff &amp; impact log
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          Every pickup logs actual weight received and builds your trust rating.
                        </span>
                      </div>
                    </li>
                  </ol>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setAuthModalState({ open: true, mode: 'donor' })}
                    className="inline-flex items-center justify-center px-6 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 active:opacity-90 cursor-pointer"
                  >
                    Join as Donor
                  </button>
                </div>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-8 flex flex-col justify-between gap-gutter-lg h-full">
                <div className="flex flex-col gap-gutter-lg">
                  <header className="flex items-start justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm uppercase tracking-widest text-light-primary">
                        FOR NGO RECEIVERS
                      </span>
                      <h3 className="font-headline text-headline-md text-light-on-surface">
                        Claim fresh food with zero guesswork
                      </h3>
                    </div>
                    <HandHeart className="w-8 h-8 text-light-primary shrink-0" aria-hidden="true" />
                  </header>

                  <ol className="flex flex-col gap-gutter-md">
                    <li className="flex items-start gap-gutter-md">
                      <CheckCircle2 className="w-5 h-5 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface">
                          Filter by dietary &amp; cold-chain fit
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          See exact quantities, allergens, and storage specs before you dispatch.
                        </span>
                      </div>
                    </li>
                    <li className="flex items-start gap-gutter-md">
                      <CheckCircle2 className="w-5 h-5 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface">
                          One-click crate reservation
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          Lock in your pickup slot and receive a private 4-digit PIN pass.
                        </span>
                      </div>
                    </li>
                    <li className="flex items-start gap-gutter-md">
                      <CheckCircle2 className="w-5 h-5 text-light-primary shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface">
                          Verified handoff reporting
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          Confirm weight received, rate food condition, or report no-shows in one tap.
                        </span>
                      </div>
                    </li>
                  </ol>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setAuthModalState({ open: true, mode: 'ngo' })}
                    className="inline-flex items-center justify-center px-6 py-3 rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
                  >
                    Apply as NGO Partner
                  </button>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Community Impact & Food Safety Story */}
        <section id="community-impact" className="py-section scroll-mt-20">
          <div className="max-w-7xl mx-auto px-5 sm:px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6">
              <ResilientImage
                src={COMMUNITY_KITCHEN_IMAGE_URL}
                alt="NGO community kitchen volunteers sorting fresh produce crates on a wooden prep table"
                fallbackLabel="St. Jude Community Table volunteers"
                className="w-full h-80 lg:h-96 object-cover rounded-lg border border-light-outline-variant"
              />
            </div>

            <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
              <span className="font-label text-label-sm uppercase tracking-widest text-light-primary">
                TRUSTED BY LOCAL KITCHENS
              </span>

              <blockquote className="font-headline text-headline-lg text-light-on-surface text-balance">
                &ldquo;Knowing exactly how many kilos of produce are waiting at 3 PM lets our cooks plan real dinners for 180 neighbors every night.&rdquo;
              </blockquote>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md text-light-on-surface">
                  Elena Morales
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Kitchen Director, St. Jude Community Table
                </span>
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-gutter-lg border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setInfoDocKey('ngo-verification')}
                  className="inline-flex items-center gap-gutter-sm text-left hover:text-light-primary transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
                  <span className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary">
                    Verified 501(c)(3) &amp; NGO vetting
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setInfoDocKey('food-safety')}
                  className="inline-flex items-center gap-gutter-sm text-left hover:text-light-primary transition-colors cursor-pointer"
                >
                  <Thermometer className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
                  <span className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary">
                    Cold-chain handoff checklists
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer
        onNavigateSection={navigateToSection}
        onOpenInfo={(key) => setInfoDocKey(key)}
      />

      {/* Interactive Modals & Drawers */}
      <PostSurplusModal
        open={postModalOpen}
        user={user}
        existingListings={cloudListings}
        donorTrustMap={donorTrustMap}
        onClose={() => setPostModalOpen(false)}
        onSubmit={handleAddListing}
      />

      <PickupPassModal
        listing={selectedListing}
        donorTrust={
          selectedListing
            ? donorTrustMap[
                selectedListing.ownerUid ||
                  selectedListing.donorKey ||
                  normalizeDonorKey(selectedListing.donorName)
              ]
            : undefined
        }
        nowMs={nowMs}
        onClose={() => setSelectedListingId(null)}
        onToggleReserve={handleToggleReserve}
        onUpdateChecklist={handleUpdateChecklist}
        onCompletePickup={handleCompletePickup}
        onReportListing={handleReportListing}
        onDeleteListing={handleDeleteListing}
      />

      <AuthOnboardingModal
        open={authModalState.open}
        initialMode={authModalState.mode}
        onClose={() => setAuthModalState((prev) => ({ ...prev, open: false }))}
        onComplete={handleAuthComplete}
      />

      <AccountActivityDrawer
        open={activityDrawerOpen}
        user={user}
        isAdmin={isAdmin}
        listings={listings}
        onClose={() => setActivityDrawerOpen(false)}
        onOpenListing={(item) => setSelectedListingId(item.id)}
        onOpenPostSurplus={handleOpenPostModal}
        onApproveListing={handleApproveListing}
        onRejectListing={handleRejectListing}
        onSignOut={handleSignOut}
        onExportCsv={handleExportCsv}
      />

      <AdminConsoleModal
        open={adminConsoleOpen}
        adminEmail={firebaseUser?.email || 'nandishragati1@gmail.com'}
        listings={listings}
        donorTrustMap={donorTrustMap}
        nowMs={nowMs}
        onClose={() => setAdminConsoleOpen(false)}
        onOpenListing={(item) => setSelectedListingId(item.id)}
        onApproveListing={handleApproveListing}
        onRejectListing={handleRejectListing}
        onDeleteListing={handleDeleteListing}
        onExportCsv={handleExportCsv}
      />

      <InfoDialog
        docKey={infoDocKey}
        onClose={() => setInfoDocKey(null)}
      />

      {/* Transient Notification Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-enter fixed bottom-5 right-5 z-50 max-w-md bg-light-inverse-surface text-light-inverse-on-surface rounded-lg px-4 py-3 shadow-lg flex items-center gap-3 border border-light-outline/30"
        >
          <span className="font-body text-body-sm flex-1">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
              className="font-label text-label-md text-light-inverse-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {toast.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-light-inverse-on-surface/80 hover:text-light-inverse-on-surface p-0.5 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
