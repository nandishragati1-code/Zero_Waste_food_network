import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  PlusCircle,
  AlertCircle,
  Camera,
  RotateCcw,
  MapPin,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Croissant,
  Carrot,
  UtensilsCrossed,
  Minus,
  Plus,
  FlipHorizontal2,
  SwitchCamera,
} from 'lucide-react';
import {
  AiPhotoCheck,
  DonorTrustRecord,
  GpsCoords,
  StorageKind,
  SurplusCategory,
  SurplusListing,
  UserProfile,
} from '../types/network';
import { ALLERGEN_OPTIONS } from '../data/seedData';
import {
  UNVERIFIED_MAX_ACTIVE_POSTS,
  VERIFIED_MAX_ACTIVE_POSTS,
  buildWatermarkedPhoto,
  findDuplicateListing,
  formatGpsShort,
  getExpiryIsoFromPreset,
  isListingExpired,
  normalizeDonorKey,
  requestCurrentGps,
} from '../utils/integrity';

interface PostSurplusModalProps {
  open: boolean;
  user: UserProfile | null;
  existingListings: SurplusListing[];
  donorTrustMap: Record<string, DonorTrustRecord>;
  onClose: () => void;
  onSubmit: (listing: SurplusListing) => void;
}

const CATEGORY_OPTIONS: {
  id: SurplusCategory;
  label: string;
  defaultStorage: StorageKind;
  suggestions: string[];
  Icon: typeof Croissant;
}[] = [
  {
    id: 'produce',
    label: 'Produce',
    defaultStorage: 'chilled',
    suggestions: ['Fresh vegetables', 'Fruit & greens', 'Root veg crate'],
    Icon: Carrot,
  },
  {
    id: 'bakery',
    label: 'Bakery',
    defaultStorage: 'ambient',
    suggestions: ['Bread & loaves', 'Pastries & buns', 'Bagels & rolls'],
    Icon: Croissant,
  },
  {
    id: 'prepared',
    label: 'Meals',
    defaultStorage: 'urgent',
    suggestions: ['Cooked meal trays', 'Sandwiches & wraps', 'Salads & grain bowls'],
    Icon: UtensilsCrossed,
  },
];

const QUANTITY_PRESETS = [
  { label: 'Small', kg: 5 },
  { label: 'Medium', kg: 15 },
  { label: 'Large', kg: 30 },
  { label: 'Bulk', kg: 50 },
];

const PICKUP_PRESETS = [
  { label: 'Next 2 hours', value: 'Today · Next 2 hours' },
  { label: 'This afternoon', value: 'Today 2:00 PM – 5:00 PM' },
  { label: 'This evening', value: 'Today 5:30 PM – 8:00 PM' },
  { label: 'Tomorrow morning', value: 'Tomorrow 8:00 AM – 11:00 AM' },
];

const PREPARED_OPTIONS = ['Made today', 'Harvested today', 'Packed today', 'Sealed & packaged'];
const BEST_BEFORE_OPTIONS = ['Serve today', 'Within 24 hours', '2–3 days chilled'];

export function PostSurplusModal({
  open,
  user,
  existingListings,
  donorTrustMap,
  onClose,
  onSubmit,
}: PostSurplusModalProps) {
  const [category, setCategory] = useState<SurplusCategory>('produce');
  const [title, setTitle] = useState('');
  const [weightKg, setWeightKg] = useState(15);
  const [pickupChoice, setPickupChoice] = useState(PICKUP_PRESETS[0].value);
  const [customPickup, setCustomPickup] = useState('');
  const [donorName, setDonorName] = useState('');
  const [address, setAddress] = useState('');

  // Freshness & safety attestation
  const [preparedLabel, setPreparedLabel] = useState(PREPARED_OPTIONS[1]);
  const [bestBeforeLabel, setBestBeforeLabel] = useState(BEST_BEFORE_OPTIONS[1]);
  const [freshnessConfirmed, setFreshnessConfirmed] = useState(false);

  // Optional details
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [storageChoice, setStorageChoice] = useState<StorageKind>('chilled');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [loadingBayNotes, setLoadingBayNotes] = useState('');
  const [allergens, setAllergens] = useState<string[]>([]);

  // Live camera & anti-fake verification state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [isMirrored, setIsMirrored] = useState(false);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoCapturedAt, setPhotoCapturedAt] = useState('');
  const [photoHash, setPhotoHash] = useState('');
  const [photoDHash, setPhotoDHash] = useState('');
  const [duplicateError, setDuplicateError] = useState<string | null>(null);

  // GPS proof state
  const [gpsCoords, setGpsCoords] = useState<GpsCoords | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // AI photo sanity check state (Gemini)
  const [aiChecking, setAiChecking] = useState(false);
  const [aiCheck, setAiCheck] = useState<AiPhotoCheck | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const rawFrameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const formScrollRef = useRef<HTMLFormElement>(null);

  const stopCameraStream = () => {
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (open) {
      setDonorName((prev) => prev || (user?.role === 'donor' ? user.organization : ''));
      setContactName((prev) => prev || user?.contactName || '');
      setError(null);
      setCameraError(null);
    } else {
      stopCameraStream();
    }
  }, [open, user]);

  useEffect(() => {
    return () => stopCameraStream();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCameraStream();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (cameraActive && video && stream) {
      if (video.srcObject !== stream) {
        video.srcObject = stream;
      }
      const playPromise = video.play();
      if (playPromise) {
        void playPromise.catch(() => {
          // Autoplay retries on loadedmetadata
        });
      }
    }
  }, [cameraActive]);

  if (!open) return null;

  const activeCategory = CATEGORY_OPTIONS.find((c) => c.id === category) ?? CATEGORY_OPTIONS[0];
  const estimatedPortions = Math.max(2, Math.round(weightKg * 2));
  const estimatedCrates = Math.max(1, Math.ceil(weightKg / 8));
  const isCustomPickup = pickupChoice === 'custom';

  const currentDonorKey = normalizeDonorKey(donorName || user?.organization || '');
  const trustRecord = currentDonorKey ? donorTrustMap[currentDonorKey] : undefined;
  const isVerifiedDonor = Boolean(trustRecord?.verified);
  const isSuspendedDonor = Boolean(trustRecord?.suspended);
  const maxAllowedPosts = isVerifiedDonor ? VERIFIED_MAX_ACTIVE_POSTS : UNVERIFIED_MAX_ACTIVE_POSTS;
  const nowMs = Date.now();
  const activePostCount = currentDonorKey
    ? existingListings.filter(
        (l) =>
          l.donorKey === currentDonorKey &&
          !l.completed &&
          l.moderationStatus !== 'rejected' &&
          !isListingExpired(l, nowMs)
      ).length
    : 0;
  const postLimitReached = Boolean(currentDonorKey) && activePostCount >= maxAllowedPosts;

  const scrollFormTop = () => {
    formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFetchGps = async (): Promise<GpsCoords | null> => {
    setGpsLoading(true);
    setGpsError(null);
    try {
      const coords = await requestCurrentGps();
      setGpsCoords(coords);
      return coords;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch GPS location.';
      setGpsError(msg);
      return null;
    } finally {
      setGpsLoading(false);
    }
  };

  const handleStartCamera = async (requestedFacing: 'environment' | 'user' = cameraFacing) => {
    setCameraError(null);
    setError(null);
    setDuplicateError(null);
    setAiError(null);
    setAiCheck(null);

    if (!window.isSecureContext) {
      setCameraError('Camera access requires HTTPS. Open the app over a secure link or use the device camera button below.');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live webcam preview is not supported in this browser. Use the device camera button below.');
      return;
    }

    const hadActiveStream = Boolean(streamRef.current);
    stopCameraStream();
    setCameraStarting(true);

    try {
      // Allow hardware/browser to fully release the previous track before reopening
      if (hadActiveStream) {
        await new Promise((resolve) => window.setTimeout(resolve, 180));
      }

      const attempts: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        },
        {
          video: { facingMode: { ideal: requestedFacing } },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let stream: MediaStream | null = null;
      let lastErr: unknown = null;

      for (const constraints of attempts) {
        try {
          const candidate = await navigator.mediaDevices.getUserMedia(constraints);
          if (candidate.getVideoTracks().length > 0) {
            stream = candidate;
            break;
          }
          candidate.getTracks().forEach((t) => t.stop());
        } catch (attemptErr: unknown) {
          lastErr = attemptErr;
          const name = attemptErr instanceof Error ? attemptErr.name : '';
          if (
            name === 'NotAllowedError' ||
            name === 'PermissionDeniedError' ||
            name === 'SecurityError'
          ) {
            throw attemptErr;
          }
        }
      }

      if (!stream) {
        throw lastErr ?? new Error('No video track available.');
      }

      let detectedFacing: string | undefined;
      try {
        detectedFacing = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
      } catch {
        detectedFacing = undefined;
      }

      const effectiveFacing: 'environment' | 'user' =
        detectedFacing === 'user'
          ? 'user'
          : detectedFacing === 'environment'
            ? 'environment'
            : requestedFacing;
      setCameraFacing(effectiveFacing);
      setIsMirrored(effectiveFacing === 'user');

      if (navigator.mediaDevices?.enumerateDevices) {
        void navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            const videoCount = devices.filter((d) => d.kind === 'videoinput').length;
            setHasMultipleCameras(videoCount > 1);
          })
          .catch(() => {});
      }

      streamRef.current = stream;
      setCameraActive(true);
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : '';
      const suffix = name ? ` (${name})` : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          `Camera permission is blocked${suffix}. Allow camera access in your browser site settings (lock icon in the address bar) and try again, or tap Use Device Camera.`
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError(
          `No camera was detected on this device${suffix}. Connect a webcam or tap Use Device Camera.`
        );
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setCameraError(
          `Your camera is currently busy or unavailable${suffix}. Close other apps using the camera and retry, or tap Use Device Camera.`
        );
      } else if (name === 'SecurityError') {
        setCameraError(
          `Camera access is blocked in this embedded view${suffix}. Open the app in a new tab or tap Use Device Camera.`
        );
      } else {
        setCameraError(
          `Could not open the live camera stream${suffix}. Retry or tap Use Device Camera.`
        );
      }
    } finally {
      setCameraStarting(false);
    }
  };

  const processCapturedCanvas = async (frameCanvas: HTMLCanvasElement, skipAi = false) => {
    setDuplicateError(null);
    setError(null);
    rawFrameCanvasRef.current = frameCanvas;

    const result = await buildWatermarkedPhoto(frameCanvas, gpsCoords);
    stopCameraStream();

    // Check against existing posts for duplicate / reused photo
    const dup = findDuplicateListing(result.sha256, result.dHash, existingListings);
    setPhotoDataUrl(result.dataUrl);
    setPhotoCapturedAt(result.capturedAt);
    setPhotoHash(result.sha256);
    setPhotoDHash(result.dHash);

    if (dup) {
      setDuplicateError(
        `This photo matches an existing listing ("${dup.title}"). Take a fresh photo of today's food.`
      );
      return;
    }

    if (!skipAi) {
      // Run real server-side Gemini photo sanity check
      void runAiPhotoVerification(result.dataUrl, category, title);
    }
  };

  const handleFlipCapturedPhoto = async () => {
    const raw = rawFrameCanvasRef.current;
    if (!raw) return;
    const flippedCanvas = document.createElement('canvas');
    flippedCanvas.width = raw.width;
    flippedCanvas.height = raw.height;
    const ctx = flippedCanvas.getContext('2d');
    if (!ctx) return;
    ctx.translate(flippedCanvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(raw, 0, 0, flippedCanvas.width, flippedCanvas.height);
    setIsMirrored((prev) => !prev);
    await processCapturedCanvas(flippedCanvas, true);
  };

  const handleNativeCameraCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCameraError(null);
    setError(null);
    setDuplicateError(null);
    setAiError(null);
    setAiCheck(null);

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not load captured photo.'));
        img.src = objectUrl;
      });
      const rawW = img.naturalWidth || 1280;
      const rawH = img.naturalHeight || 960;
      const scale = rawW > 1280 ? 1280 / rawW : 1;
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = Math.round(rawW * scale);
      frameCanvas.height = Math.round(rawH * scale);
      const ctx = frameCanvas.getContext('2d');
      if (!ctx) {
        setCameraError('Could not process the captured image.');
        return;
      }
      ctx.drawImage(img, 0, 0, frameCanvas.width, frameCanvas.height);
      await processCapturedCanvas(frameCanvas);
    } catch {
      setCameraError('Could not read the captured photo. Please try again.');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const runAiPhotoVerification = async (
    imageDataUrl: string,
    selectedCategory: SurplusCategory,
    listingTitle: string
  ) => {
    setAiChecking(true);
    setAiError(null);
    setAiCheck(null);
    try {
      const response = await fetch('/api/verify-food-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          category: selectedCategory,
          title: listingTitle,
        }),
      });
      const data = (await response.json()) as AiPhotoCheck & { error?: string };
      if (!response.ok) {
        setAiError(data.error || 'Could not complete AI photo check right now.');
        return;
      }
      setAiCheck(data);
    } catch {
      setAiError('Could not reach AI photo verifier. Check your connection and retry.');
    } finally {
      setAiChecking(false);
    }
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera stream is still warming up. Wait a moment and tap Capture again.');
      return;
    }

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = video.videoWidth;
    frameCanvas.height = video.videoHeight;
    const ctx = frameCanvas.getContext('2d');
    if (!ctx) return;
    if (isMirrored) {
      ctx.translate(frameCanvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, frameCanvas.width, frameCanvas.height);

    await processCapturedCanvas(frameCanvas);
  };

  const handleSwitchCamera = () => {
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    void handleStartCamera(nextFacing);
  };

  const handleRetakePhoto = () => {
    rawFrameCanvasRef.current = null;
    setPhotoDataUrl(null);
    setPhotoCapturedAt('');
    setPhotoHash('');
    setPhotoDHash('');
    setDuplicateError(null);
    setAiCheck(null);
    setAiError(null);
    void handleStartCamera(cameraFacing);
  };

  const handleCategoryChange = (next: SurplusCategory) => {
    setCategory(next);
    const match = CATEGORY_OPTIONS.find((c) => c.id === next);
    if (match) setStorageChoice(match.defaultStorage);
    if (next === 'bakery') setPreparedLabel('Made today');
    if (next === 'produce') setPreparedLabel('Harvested today');
    if (next === 'prepared') setPreparedLabel('Made today');
  };

  const adjustWeight = (delta: number) => {
    setWeightKg((prev) => Math.max(1, Math.min(500, prev + delta)));
  };

  const toggleAllergen = (name: string) => {
    setAllergens((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalPickupWindow = isCustomPickup ? customPickup.trim() : pickupChoice;

    if (isSuspendedDonor) {
      setError('This donor account is paused due to repeated reports. Contact moderators to review.');
      scrollFormTop();
      return;
    }
    if (postLimitReached) {
      setError(
        `Active post limit reached (${activePostCount}/${maxAllowedPosts}). Complete or wait for an existing post to expire before adding another.`
      );
      scrollFormTop();
      return;
    }
    if (!photoDataUrl) {
      setError('Capture a live photo of the food before posting.');
      scrollFormTop();
      return;
    }
    if (duplicateError) {
      setError('Duplicate photo detected. Retake a fresh photo of today’s food.');
      scrollFormTop();
      return;
    }
    if (aiChecking) {
      setError('Wait a moment while the AI photo check finishes.');
      scrollFormTop();
      return;
    }
    if (aiCheck && !aiCheck.approved) {
      setError(`AI photo check rejected this image: ${aiCheck.issues[0] || aiCheck.summary}`);
      scrollFormTop();
      return;
    }
    if (!title.trim()) {
      setError('Enter or tap what food you are sharing.');
      scrollFormTop();
      return;
    }
    if (!donorName.trim()) {
      setError('Enter your shop, bakery, or kitchen name.');
      scrollFormTop();
      return;
    }
    if (!address.trim()) {
      setError('Add a pickup address so volunteers know where to go.');
      scrollFormTop();
      return;
    }
    if (!finalPickupWindow) {
      setError('Pick a pickup time window.');
      scrollFormTop();
      return;
    }
    if (!freshnessConfirmed) {
      setError('Confirm that this food is fresh, safe, and accurately pictured.');
      scrollFormTop();
      return;
    }

    const storageLabel =
      storageChoice === 'urgent'
        ? 'Urgent · Same-Day'
        : storageChoice === 'chilled'
          ? 'Chilled · 4°C'
          : 'Ambient · Dry Crates';

    const donorKey = normalizeDonorKey(donorName);
    const verified = Boolean(donorTrustMap[donorKey]?.verified);

    const newListing: SurplusListing = {
      id: `surplus-${Date.now()}`,
      title: title.trim(),
      donorName: donorName.trim(),
      donorKey,
      distanceKm: Number((0.6 + (title.length % 19) * 0.15).toFixed(1)),
      weightKg,
      portions: estimatedPortions,
      crates: estimatedCrates,
      category,
      storageKind: storageChoice,
      storageLabel,
      pickupWindow: finalPickupWindow,
      expiresAt: getExpiryIsoFromPreset(finalPickupWindow),
      preparedLabel,
      bestBeforeLabel,
      imageUrl: photoDataUrl,
      imageAlt: `${title.trim()} live verified capture`,
      photoCapturedLive: true,
      photoCapturedAt: photoCapturedAt || new Date().toISOString(),
      photoHash,
      photoDHash,
      gpsCoords: gpsCoords ?? undefined,
      aiCheck: aiCheck ?? undefined,
      moderationStatus: verified ? 'approved' : 'pending',
      reports: [],
      address: address.trim(),
      loadingBayNotes:
        loadingBayNotes.trim() ||
        'Check in at the main counter upon arrival and mention Zero Waste Food Network.',
      contactName: contactName.trim() || 'On-duty kitchen lead',
      contactPhone: contactPhone.trim() || '(503) 555-0100',
      allergens: allergens.length > 0 ? allergens : ['None listed'],
      description: `${preparedLabel} · Best before: ${bestBeforeLabel}. Freshly captured surplus from ${donorName.trim()}.`,
      reserved: false,
      createdByUser: true,
    };

    onSubmit(newListing);
    stopCameraStream();
    setTitle('');
    setAddress('');
    setCustomPickup('');
    setPickupChoice(PICKUP_PRESETS[0].value);
    setWeightKg(15);
    setLoadingBayNotes('');
    setAllergens([]);
    setContactPhone('');
    setShowMoreDetails(false);
    setFreshnessConfirmed(false);
    setPhotoDataUrl(null);
    setPhotoCapturedAt('');
    setPhotoHash('');
    setPhotoDHash('');
    setDuplicateError(null);
    setAiCheck(null);
    setAiError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-surplus-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCameraStream();
          onClose();
        }
      }}
    >
      <div className="animate-modal-enter bg-light-surface-container-lowest border border-light-outline-variant rounded-lg w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <header className="px-6 py-4 border-b border-light-outline-variant flex items-center justify-between gap-4">
          <div>
            <h2
              id="post-surplus-title"
              className="font-headline text-headline-md text-light-on-surface"
            >
              Post verified surplus food
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Live camera photo, GPS stamp, duplicate check &amp; AI screening built in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-10 h-10 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <form
          ref={formScrollRef}
          onSubmit={handleSubmit}
          noValidate
          className="overflow-y-auto px-6 py-5 flex flex-col gap-5"
        >
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Post Limit / Suspension Notice */}
          {currentDonorKey && (
            <div
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded border font-body text-body-sm ${
                isSuspendedDonor || postLimitReached
                  ? 'border-light-error/40 bg-light-error-container/35 text-light-on-error-container'
                  : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant'
              }`}
            >
              <span>
                {isSuspendedDonor
                  ? `${donorName} is temporarily paused due to reports.`
                  : isVerifiedDonor
                    ? `Verified donor · ${activePostCount}/${maxAllowedPosts} active posts`
                    : `New donor · ${activePostCount}/${maxAllowedPosts} active posts (first posts go to review queue)`}
              </span>
            </div>
          )}

          {/* 1. Live Camera-Only Capture (Gallery uploads disabled) */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-label-md text-light-on-surface">
                1. Live camera photo <span className="text-light-error" aria-hidden="true">*</span>
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Camera only · Auto-stamped with time &amp; GPS
              </span>
            </div>

            {photoDataUrl ? (
              <div className="border border-light-outline-variant rounded-lg overflow-hidden bg-light-surface">
                <img
                  src={photoDataUrl}
                  alt="Captured live surplus food photo with timestamp watermark"
                  className="w-full h-56 object-cover"
                />

                <div className="px-4 py-3 flex flex-col gap-2.5 border-t border-light-outline-variant">
                  {duplicateError && (
                    <div className="flex items-start gap-2 p-2.5 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{duplicateError}</span>
                    </div>
                  )}

                  {!duplicateError && aiChecking && (
                    <div className="flex items-center gap-2 text-light-on-surface-variant font-body text-body-sm">
                      <Loader2 className="w-4 h-4 animate-spin text-light-primary shrink-0" aria-hidden="true" />
                      <span>Running AI food &amp; freshness photo check…</span>
                    </div>
                  )}

                  {!duplicateError && aiCheck && (
                    <div
                      className={`flex items-start gap-2 p-2.5 rounded font-body text-body-sm ${
                        aiCheck.approved
                          ? 'bg-light-secondary-container/60 text-light-on-secondary-container'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {aiCheck.approved ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-light-primary" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-label-md">
                          {aiCheck.approved
                            ? `AI photo check passed (${Math.round(aiCheck.confidence * 100)}% confidence)`
                            : 'AI photo check flagged this image'}
                        </span>
                        <span>{aiCheck.summary}</span>
                        {aiCheck.issues.length > 0 && (
                          <span className="text-[12px] opacity-90">
                            Issues: {aiCheck.issues.join(' · ')}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {!duplicateError && aiError && (
                    <div className="flex items-start justify-between gap-2 p-2.5 rounded bg-light-surface-container-low border border-warning/30 font-body text-body-sm text-light-on-surface">
                      <span>{aiError}</span>
                      <button
                        type="button"
                        onClick={() => void runAiPhotoVerification(photoDataUrl, category, title)}
                        className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Retry check
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Live watermark stamped
                    </span>
                    <div className="flex items-center gap-2">
                      {rawFrameCanvasRef.current && (
                        <button
                          type="button"
                          onClick={() => void handleFlipCapturedPhoto()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                        >
                          <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Flip</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleRetakePhoto}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Retake live photo</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : cameraActive ? (
              <div className="border border-light-outline-variant rounded-lg overflow-hidden bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  onLoadedMetadata={(e) => {
                    void e.currentTarget.play().catch(() => {});
                  }}
                  onCanPlay={(e) => {
                    void e.currentTarget.play().catch(() => {});
                  }}
                  className={`w-full h-60 object-cover transition-transform duration-150 ${isMirrored ? '-scale-x-100' : ''}`}
                />
                <div className="px-4 py-3 bg-[#1B221C] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsMirrored((prev) => !prev)}
                      title="Flip left and right sides"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-label text-label-sm transition-colors cursor-pointer ${
                        isMirrored
                          ? 'bg-white/20 text-[#EEF2EB]'
                          : 'text-[#EEF2EB] hover:bg-white/10'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Flip</span>
                    </button>
                    {hasMultipleCameras && (
                      <button
                        type="button"
                        onClick={handleSwitchCamera}
                        title="Switch front or back camera"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-[#EEF2EB] font-label text-label-sm hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <SwitchCamera className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Switch</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={stopCameraStream}
                      className="px-3 py-1.5 rounded text-[#EEF2EB] font-label text-label-md hover:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCaptureFrame()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      <span>Capture</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border-2 border-dashed border-light-outline-variant bg-light-surface p-5 flex flex-col items-center text-center gap-2.5">
                <div className="w-11 h-11 rounded-full bg-light-surface-container-low flex items-center justify-center text-light-primary">
                  <Camera className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-title text-title-md text-light-on-surface">
                    Take a live photo of the food
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant max-w-sm">
                    Gallery uploads are turned off so old or stock photos cannot be posted.
                  </p>
                </div>
                <input
                  ref={nativeCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handleNativeCameraCapture(e)}
                  className="sr-only"
                  aria-label="Capture photo with device camera"
                />
                {cameraError && (
                  <p className="font-body text-body-sm text-light-error max-w-md">
                    {cameraError}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() => void handleStartCamera()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {cameraStarting ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{cameraStarting ? 'Opening camera…' : 'Open Live Camera'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => nativeCameraInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-light-primary" aria-hidden="true" />
                    <span>Use Device Camera</span>
                  </button>
                </div>
              </div>
            )}

            {/* GPS Location Verification Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-low">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin
                  className={`w-4 h-4 shrink-0 ${gpsCoords ? 'text-light-primary' : 'text-light-on-surface-variant'}`}
                  aria-hidden="true"
                />
                <span className="font-body text-body-sm text-light-on-surface truncate">
                  {gpsCoords
                    ? `GPS verified · ${formatGpsShort(gpsCoords)}`
                    : gpsError
                      ? gpsError
                      : 'Location not captured yet (recommended to confirm address)'}
                </span>
              </div>
              <button
                type="button"
                disabled={gpsLoading}
                onClick={() => void handleFetchGps()}
                className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {gpsLoading ? 'Locating…' : gpsCoords ? 'Refresh GPS' : 'Verify GPS'}
              </button>
            </div>
          </div>

          {/* 2. Food Type */}
          <fieldset className="flex flex-col gap-2">
            <legend className="font-label text-label-md text-light-on-surface mb-1">
              2. Type of food
            </legend>
            <div className="grid grid-cols-3 gap-2.5">
              {CATEGORY_OPTIONS.map(({ id, label, Icon }) => {
                const active = category === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleCategoryChange(id)}
                    aria-pressed={active}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-2 py-2.5 px-3 rounded-lg border font-label text-label-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary'
                        : 'bg-light-surface text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 3. What food is it? */}
          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                3. What food is it?
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={`e.g., ${activeCategory.suggestions[0]}`}
                className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {activeCategory.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setTitle(suggestion);
                    if (error) setError(null);
                  }}
                  className={`px-3 py-1 rounded-full font-body text-body-sm border transition-colors cursor-pointer ${
                    title === suggestion
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant border-transparent hover:border-light-outline-variant'
                  }`}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Quantity */}
          <fieldset className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <legend className="font-label text-label-md text-light-on-surface">
                4. Roughly how much?
              </legend>
              <span className="font-mono text-body-sm tabular-nums text-light-primary">
                ~{estimatedPortions} meals · {estimatedCrates} {estimatedCrates === 1 ? 'crate' : 'crates'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {QUANTITY_PRESETS.map((preset) => {
                const active = weightKg === preset.kg;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setWeightKg(preset.kg)}
                    aria-pressed={active}
                    className={`flex flex-col items-center py-2 px-2 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary'
                        : 'bg-light-surface text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    <span className="font-label text-label-md">{preset.label}</span>
                    <span className="font-mono text-[12px] tabular-nums opacity-85">
                      {preset.kg} kg
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Fine-tune weight
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => adjustWeight(-1)}
                  aria-label="Decrease weight by 1 kg"
                  className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-mono text-title-md tabular-nums min-w-[56px] text-center text-light-on-surface">
                  {weightKg} kg
                </span>
                <button
                  type="button"
                  onClick={() => adjustWeight(1)}
                  aria-label="Increase weight by 1 kg"
                  className="w-8 h-8 inline-flex items-center justify-center rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </fieldset>

          {/* 5. Pickup Time (auto-expires when window closes) */}
          <fieldset className="flex flex-col gap-2">
            <legend className="font-label text-label-md text-light-on-surface mb-1">
              5. Pickup time <span className="font-normal text-light-on-surface-variant">(auto-expires after window)</span>
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {PICKUP_PRESETS.map((preset) => {
                const active = pickupChoice === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPickupChoice(preset.value)}
                    aria-pressed={active}
                    className={`py-2 px-3 rounded-lg border font-label text-label-md text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary'
                        : 'bg-light-surface text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPickupChoice('custom')}
              className="self-start font-body text-body-sm text-light-primary hover:underline cursor-pointer"
            >
              {isCustomPickup ? 'Enter your own pickup time below' : 'Or enter a custom time'}
            </button>
            {isCustomPickup && (
              <input
                type="text"
                value={customPickup}
                onChange={(e) => setCustomPickup(e.target.value)}
                placeholder="e.g., Today 3:00 PM – 4:30 PM"
                className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            )}
          </fieldset>

          {/* 6. Shop Name & Address */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                6. Your shop or kitchen
              </span>
              <input
                type="text"
                value={donorName}
                onChange={(e) => {
                  setDonorName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g., Riverbend Bakery"
                className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Pickup address
              </span>
              <input
                type="text"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Street address"
                className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </label>
          </div>

          {/* 7. Freshness & Best Before Confirmation */}
          <div className="p-4 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-3">
            <div className="flex items-center gap-2 text-light-primary">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md">Freshness confirmation</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-variant">Prepared / packed</span>
                <select
                  value={preparedLabel}
                  onChange={(e) => setPreparedLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                >
                  {PREPARED_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-variant">Best before</span>
                <select
                  value={bestBeforeLabel}
                  onChange={(e) => setBestBeforeLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                >
                  {BEST_BEFORE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={freshnessConfirmed}
                onChange={(e) => {
                  setFreshnessConfirmed(e.target.checked);
                  if (error) setError(null);
                }}
                className="mt-1 h-4 w-4 accent-light-primary rounded shrink-0"
              />
              <span className="font-body text-body-sm text-light-on-surface">
                I confirm this photo shows the real food available right now and it is safe to eat.
              </span>
            </label>
          </div>

          {/* Optional Extra Details */}
          <div className="border-t border-light-outline-variant pt-3">
            <button
              type="button"
              onClick={() => setShowMoreDetails((prev) => !prev)}
              aria-expanded={showMoreDetails}
              className="w-full flex items-center justify-between text-left py-1 text-light-on-surface hover:text-light-primary transition-colors cursor-pointer"
            >
              <span className="font-label text-label-md">More details (optional)</span>
              <span className="inline-flex items-center gap-1 font-body text-body-sm text-light-on-surface-variant">
                <span>{showMoreDetails ? 'Hide' : 'Storage, phone, notes & allergens'}</span>
                {showMoreDetails ? (
                  <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
              </span>
            </button>

            {showMoreDetails && (
              <div className="pt-4 flex flex-col gap-4">
                <fieldset className="flex flex-col gap-2">
                  <legend className="font-label text-label-md text-light-on-surface mb-1">
                    Storage condition
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'ambient', label: 'Room temp' },
                        { id: 'chilled', label: 'Chilled · 4°C' },
                        { id: 'urgent', label: 'Urgent · Same-Day' },
                      ] as const
                    ).map((opt) => {
                      const active = storageChoice === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStorageChoice(opt.id)}
                          aria-pressed={active}
                          className={`px-3.5 py-1.5 rounded-full font-label text-label-md transition-colors cursor-pointer ${
                            active
                              ? opt.id === 'urgent'
                                ? 'bg-light-tertiary-container text-light-on-tertiary-container border border-light-tertiary/30'
                                : 'bg-light-secondary-container text-light-on-secondary-container border border-light-primary/30'
                              : 'bg-light-surface border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">Contact name</span>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Person at pickup"
                      className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">Contact phone</span>
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="(503) 555-0123"
                      className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Pickup instructions</span>
                  <textarea
                    rows={2}
                    value={loadingBayNotes}
                    onChange={(e) => setLoadingBayNotes(e.target.value)}
                    placeholder="Side door, parking tip, or bring bags"
                    className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary resize-none"
                  />
                </label>

                <fieldset className="flex flex-col gap-2">
                  <legend className="font-label text-label-md text-light-on-surface mb-1">
                    Contains allergens
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {ALLERGEN_OPTIONS.map((item) => {
                      const checked = allergens.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleAllergen(item)}
                          aria-pressed={checked}
                          className={`px-3 py-1.5 rounded text-body-sm font-body border transition-colors cursor-pointer ${
                            checked
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : 'bg-light-surface text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-low'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            )}
          </div>

          <footer className="pt-4 border-t border-light-outline-variant flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                onClose();
              }}
              className="px-5 py-2.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={aiChecking || isSuspendedDonor || postLimitReached}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:opacity-60 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isVerifiedDonor ? 'Post Food' : 'Submit for Review'}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
