import React, { useEffect, useState } from 'react';
import { X, Store, HandHeart, AlertCircle, Loader2, CheckCircle2 } from 'lucide-react';
import { AuthModalMode, UserProfile } from '../types/network';
import { useFirebase } from '../context/FirebaseContext';

interface AuthOnboardingModalProps {
  open: boolean;
  initialMode: AuthModalMode;
  onClose: () => void;
  onComplete: (profile: UserProfile, isNewJoin: boolean) => void;
}

export function AuthOnboardingModal({
  open,
  initialMode,
  onClose,
  onComplete,
}: AuthOnboardingModalProps) {
  const { firebaseUser, profile, signInWithGoogle, saveUserProfile } = useFirebase();

  const [role, setRole] = useState<'donor' | 'ngo'>('donor');
  const [organization, setOrganization] = useState('');
  const [contactName, setContactName] = useState('');
  const [businessType, setBusinessType] = useState('Bakery / Café');
  const [registrationId, setRegistrationId] = useState('');
  const [dailyMeals, setDailyMeals] = useState('120');
  const [neighborhood, setNeighborhood] = useState('');
  const [hasColdChain, setHasColdChain] = useState(true);
  const [safetyAccepted, setSafetyAccepted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      if (initialMode === 'ngo') setRole('ngo');
      else if (profile?.role) setRole(profile.role);
      else setRole('donor');

      setOrganization(profile?.organization || '');
      setContactName(profile?.contactName || firebaseUser?.displayName || '');
      setBusinessType(profile?.businessType || 'Bakery / Café');
      setRegistrationId(profile?.registrationId || '');
      setDailyMeals(String(profile?.dailyMealsServed || 120));
      setNeighborhood(profile?.neighborhood || '');
      setHasColdChain(profile?.hasColdChain ?? true);
      setError(null);
    }
  }, [open, initialMode, firebaseUser, profile]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      const signedIn = await signInWithGoogle();
      setContactName((prev) => prev || signedIn.displayName || '');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed before completing.');
      } else if (msg.includes('unauthorized-domain')) {
        setError(
          'This domain is not yet authorized in Firebase Auth. Add your Netlify or preview domain in Firebase Console > Authentication > Settings > Authorized domains.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!firebaseUser) {
      setError('Sign in with Google first to save your profile.');
      return;
    }
    if (!organization.trim() || organization.trim().length < 2) {
      setError(role === 'donor' ? 'Enter your business or kitchen name.' : 'Enter your NGO or shelter name.');
      return;
    }
    if (!contactName.trim()) {
      setError('Enter a primary contact name.');
      return;
    }
    if (!safetyAccepted) {
      setError('Confirm the food safety and Good Samaritan handoff agreement to continue.');
      return;
    }

    setBusy(true);
    try {
      const isNew = !profile;
      const saved = await saveUserProfile({
        role,
        organization: organization.trim(),
        contactName: contactName.trim(),
        businessType: role === 'donor' ? businessType : undefined,
        registrationId: role === 'ngo' ? registrationId.trim() || '501(c)(3) Pending' : undefined,
        dailyMealsServed: role === 'ngo' ? Math.max(10, Number(dailyMeals) || 100) : undefined,
        hasColdChain: role === 'ngo' ? hasColdChain : undefined,
        neighborhood: neighborhood.trim() || 'Local District',
      });
      onComplete(saved, isNew);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save your profile right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter bg-light-surface-container-lowest border border-light-outline-variant rounded-lg w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <header className="px-6 py-5 border-b border-light-outline-variant flex items-start justify-between gap-4">
          <div>
            <p className="font-label text-label-sm uppercase tracking-widest text-light-primary">
              Zero Waste Food Network
            </p>
            <h2
              id="auth-modal-title"
              className="font-headline text-headline-md text-light-on-surface mt-0.5"
            >
              {firebaseUser
                ? 'Complete your organization profile'
                : 'Sign in with Google'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-10 h-10 rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="overflow-y-auto px-6 py-5 flex flex-col gap-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {!firebaseUser ? (
            <div className="flex flex-col gap-4 items-center text-center py-4">
              <p className="font-body text-body-md text-light-on-surface-variant max-w-sm">
                Sign in with your verified Google account to post live surplus food, reserve pickups with private PIN passes, and sync across all your devices.
              </p>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full max-w-xs inline-flex items-center justify-center gap-3 px-6 py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{busy ? 'Signing in…' : 'Continue with Google'}</span>
              </button>

              <p className="font-body text-body-sm text-light-on-surface-variant">
                Your email stays private and is never shown on public listings.
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitProfile(e)} noValidate className="flex flex-col gap-4">
              <div className="flex items-center gap-2 px-3.5 py-2 rounded bg-light-secondary-container/60 text-light-on-secondary-container font-body text-body-sm">
                <CheckCircle2 className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
                <span className="truncate">Signed in as {firebaseUser.email}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole('donor')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded border font-label text-label-md transition-colors cursor-pointer ${
                    role === 'donor'
                      ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary/40'
                      : 'bg-light-surface border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Food Donor</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('ngo')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded border font-label text-label-md transition-colors cursor-pointer ${
                    role === 'ngo'
                      ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary/40'
                      : 'bg-light-surface border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <HandHeart className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>NGO Receiver</span>
                </button>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  {role === 'donor' ? 'Business or kitchen name' : 'NGO or shelter name'}
                </span>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder={role === 'donor' ? 'e.g., Meadowbrook Market' : 'e.g., Harbor House Kitchen'}
                  className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                  required
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Contact name</span>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                  required
                />
              </label>

              {role === 'donor' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">Donor type</span>
                    <select
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                    >
                      <option>Bakery / Café</option>
                      <option>Grocer / Farm Co-op</option>
                      <option>Restaurant / Catering</option>
                      <option>University / Commissary</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">Neighborhood</span>
                    <input
                      type="text"
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      placeholder="e.g., East Market District"
                      className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </label>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface">
                        501(c)(3) / Charity ID
                      </span>
                      <input
                        type="text"
                        value={registrationId}
                        onChange={(e) => setRegistrationId(e.target.value)}
                        placeholder="Optional during onboarding"
                        className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface">
                        Daily meals served
                      </span>
                      <input
                        type="number"
                        min="10"
                        value={dailyMeals}
                        onChange={(e) => setDailyMeals(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-mono text-mono-md tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                      />
                    </label>
                  </div>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasColdChain}
                      onChange={(e) => setHasColdChain(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-light-primary rounded"
                    />
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      We have insulated totes or chilled transport for 4°C produce &amp; prepared meals.
                    </span>
                  </label>
                </>
              )}

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyAccepted}
                  onChange={(e) => setSafetyAccepted(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-light-primary rounded"
                />
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  I agree to follow Zero Waste Food Network cold-chain and handoff safety standards.
                </span>
              </label>

              <footer className="pt-3 border-t border-light-outline-variant flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>Save profile</span>
                </button>
              </footer>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
