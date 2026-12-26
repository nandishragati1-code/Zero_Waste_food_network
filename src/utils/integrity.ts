import { GpsCoords, SurplusListing } from '../types/network';

export const UNVERIFIED_MAX_ACTIVE_POSTS = 2;
export const VERIFIED_MAX_ACTIVE_POSTS = 10;
export const DUPLICATE_DHASH_THRESHOLD = 8;
export const AUTO_FLAG_REPORT_THRESHOLD = 2;

export function normalizeDonorKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function generatePinCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function formatGpsShort(coords: GpsCoords): string {
  const latDir = coords.lat >= 0 ? 'N' : 'S';
  const lngDir = coords.lng >= 0 ? 'E' : 'W';
  return `${Math.abs(coords.lat).toFixed(4)}°${latDir}, ${Math.abs(coords.lng).toFixed(4)}°${lngDir}`;
}

export function getExpiryIsoFromPreset(pickupWindow: string): string {
  const lower = pickupWindow.toLowerCase();
  const now = Date.now();
  if (lower.includes('next 2 hours')) return new Date(now + 2 * 60 * 60 * 1000).toISOString();
  if (lower.includes('afternoon')) return new Date(now + 5 * 60 * 60 * 1000).toISOString();
  if (lower.includes('evening')) return new Date(now + 8 * 60 * 60 * 1000).toISOString();
  if (lower.includes('tomorrow')) return new Date(now + 24 * 60 * 60 * 1000).toISOString();
  return new Date(now + 6 * 60 * 60 * 1000).toISOString();
}

export function isListingExpired(listing: SurplusListing, nowMs: number): boolean {
  if (listing.completed) return false;
  const expiresMs = Date.parse(listing.expiresAt);
  if (Number.isNaN(expiresMs)) return false;
  return nowMs > expiresMs;
}

export function formatTimeRemaining(expiresAt: string, nowMs: number): string {
  const diffMs = Date.parse(expiresAt) - nowMs;
  if (Number.isNaN(diffMs)) return 'Active';
  if (diffMs <= 0) return 'Expired';
  const mins = Math.ceil(diffMs / 60000);
  if (mins < 60) return `Expires in ${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `Expires in ${hours}h ${remMins}m` : `Expires in ${hours}h`;
}

export function computeDHashFromCanvas(sourceCanvas: HTMLCanvasElement): string {
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = 9;
  sampleCanvas.height = 8;
  const ctx = sampleCanvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(sourceCanvas, 0, 0, 9, 8);
  const imgData = ctx.getImageData(0, 0, 9, 8).data;

  const bits: number[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const idxLeft = (y * 9 + x) * 4;
      const idxRight = (y * 9 + x + 1) * 4;
      const lumLeft = 0.299 * imgData[idxLeft] + 0.587 * imgData[idxLeft + 1] + 0.114 * imgData[idxLeft + 2];
      const lumRight = 0.299 * imgData[idxRight] + 0.587 * imgData[idxRight + 1] + 0.114 * imgData[idxRight + 2];
      bits.push(lumLeft > lumRight ? 1 : 0);
    }
  }

  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    const nibble = (bits[i] << 3) | (bits[i + 1] << 2) | (bits[i + 2] << 1) | bits[i + 3];
    hex += nibble.toString(16);
  }
  return hex;
}

export function hammingDistanceHex(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return 64;
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    const xor = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    dist +=
      (xor & 1) +
      ((xor >> 1) & 1) +
      ((xor >> 2) & 1) +
      ((xor >> 3) & 1);
  }
  return dist;
}

export async function computeSha256Hex(input: string): Promise<string> {
  if (!window.crypto?.subtle) {
    return `${input.length}-${input.slice(32, 64)}`;
  }
  const bytes = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function findDuplicateListing(
  sha256: string,
  dHash: string,
  listings: SurplusListing[]
): SurplusListing | null {
  for (const item of listings) {
    if (sha256 && item.photoHash && item.photoHash === sha256) {
      return item;
    }
    if (dHash && item.photoDHash && hammingDistanceHex(dHash, item.photoDHash) <= DUPLICATE_DHASH_THRESHOLD) {
      return item;
    }
  }
  return null;
}

export async function buildWatermarkedPhoto(
  sourceCanvas: HTMLCanvasElement,
  coords: GpsCoords | null
): Promise<{ dataUrl: string; sha256: string; dHash: string; capturedAt: string }> {
  const MAX_WIDTH = 720;
  const scale = Math.min(1, MAX_WIDTH / Math.max(sourceCanvas.width, sourceCanvas.height));
  const width = Math.max(1, Math.round(sourceCanvas.width * scale));
  const height = Math.max(1, Math.round(sourceCanvas.height * scale));

  // Compute perceptual hash on clean frame BEFORE watermark strip is added
  const cleanCanvas = document.createElement('canvas');
  cleanCanvas.width = width;
  cleanCanvas.height = height;
  const cleanCtx = cleanCanvas.getContext('2d');
  if (!cleanCtx) {
    throw new Error('Could not initialize image canvas.');
  }
  cleanCtx.fillStyle = '#FFFFFF';
  cleanCtx.fillRect(0, 0, width, height);
  cleanCtx.drawImage(sourceCanvas, 0, 0, width, height);
  const dHash = computeDHashFromCanvas(cleanCanvas);

  // Stamp verified live-capture timestamp & GPS caption strip
  const capturedAt = new Date().toISOString();
  const displayTime = new Date(capturedAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const locationLine = coords
    ? `GPS ${formatGpsShort(coords)} (±${Math.round(coords.accuracyMeters ?? 25)}m)`
    : 'GPS location unverified';

  const barHeight = Math.max(44, Math.round(height * 0.085));
  const fontSize = Math.max(13, Math.round(barHeight * 0.34));

  cleanCtx.fillStyle = 'rgba(24, 29, 25, 0.84)';
  cleanCtx.fillRect(0, height - barHeight, width, barHeight);

  cleanCtx.fillStyle = '#86D89C';
  cleanCtx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
  cleanCtx.textBaseline = 'middle';
  cleanCtx.fillText('LIVE VERIFIED CAPTURE', 16, height - barHeight * 0.65);

  cleanCtx.fillStyle = '#EEF2EB';
  cleanCtx.font = `500 ${Math.max(12, Math.round(fontSize * 0.92))}px ui-monospace, monospace`;
  cleanCtx.fillText(`${displayTime}  ·  ${locationLine}`, 16, height - barHeight * 0.28);

  const dataUrl = cleanCanvas.toDataURL('image/jpeg', 0.62);
  const sha256 = await computeSha256Hex(dataUrl);

  return { dataUrl, sha256, dHash, capturedAt };
}

export function requestCurrentGps(): Promise<GpsCoords> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location services are not supported on this device.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
          capturedAt: new Date().toISOString(),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission denied. Allow location access to verify pickup address.'));
        } else {
          reject(new Error('Could not read GPS location. Move near a window or retry.'));
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}
