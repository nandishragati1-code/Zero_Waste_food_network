import { useState } from 'react';
import { Leaf, Menu, X, ClipboardList, Sun, Moon, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../types/network';

interface HeaderProps {
  user: UserProfile | null;
  reservedCount: number;
  reviewCount?: number;
  isAdmin?: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenAuth: (mode: 'signin' | 'join') => void;
  onOpenActivity: () => void;
  onOpenAdminConsole?: () => void;
  onNavigateSection: (id: string) => void;
}

export function Header({
  user,
  reservedCount,
  reviewCount = 0,
  isAdmin = false,
  theme,
  onToggleTheme,
  onOpenAuth,
  onOpenActivity,
  onOpenAdminConsole,
  onNavigateSection,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: 'Live Surplus', target: 'surplus-board' },
    { label: 'For Donors', target: 'how-it-works' },
    { label: 'For NGOs', target: 'how-it-works' },
    { label: 'Impact', target: 'community-impact' },
  ];

  const handleNavClick = (target: string) => {
    setMobileMenuOpen(false);
    onNavigateSection(target);
  };

  return (
    <header className="sticky top-0 z-30 bg-light-surface-container-lowest/95 backdrop-blur-sm border-b border-light-outline-variant">
      <div className="max-w-7xl mx-auto px-5 sm:px-page-margin h-16 sm:h-20 flex items-center justify-between gap-gutter-lg">
        {/* Brand Zone */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setMobileMenuOpen(false);
          }}
          className="inline-flex items-center gap-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded whitespace-nowrap shrink-0"
        >
          <Leaf className="w-6 h-6 sm:w-7 sm:h-7 text-light-primary shrink-0" aria-hidden="true" />
          <span className="font-headline text-[20px] sm:text-[24px] leading-tight font-semibold text-light-primary whitespace-nowrap">
            Zero Waste Food Network
          </span>
        </a>

        {/* Primary Navigation Links */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-gutter-xl">
          {navItems.map((item) => (
            <a
              key={item.label}
              href={`#${item.target}`}
              onClick={(e) => {
                e.preventDefault();
                handleNavClick(item.target);
              }}
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary hover:underline underline-offset-4 transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Actions Zone */}
        <div className="hidden sm:flex items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="inline-flex items-center justify-center w-10 h-10 rounded text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          {user ? (
            isAdmin && onOpenAdminConsole ? (
              <div className="flex items-center gap-gutter-sm shrink-0">
                <button
                  type="button"
                  onClick={onOpenAdminConsole}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Admin Console</span>
                  {reviewCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-mono text-[11px] leading-none tabular-nums">
                      {reviewCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenActivity}
                  aria-label="Account and activity"
                  title="Account & activity"
                  className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-secondary-container text-light-on-secondary-container transition-colors duration-state-change hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary shrink-0 cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenActivity}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg transition-colors duration-state-change hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAdmin ? (
                  <ShieldCheck className="w-4 h-4 shrink-0 text-light-primary" aria-hidden="true" />
                ) : (
                  <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span className="max-w-[160px] truncate">
                  {isAdmin ? 'Admin' : user.organization}
                </span>
                {(reservedCount > 0 || reviewCount > 0) && (
                  <span className="font-mono text-[12px] tabular-nums opacity-85">
                    ({reservedCount + reviewCount})
                  </span>
                )}
              </button>
            )
          ) : (
            <>
              {(reservedCount > 0 || reviewCount > 0) && (
                <button
                  type="button"
                  onClick={onOpenActivity}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-light-primary font-label text-label-md transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {reviewCount > 0 ? `Review (${reviewCount})` : `Pickups (${reservedCount})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="inline-flex items-center justify-center px-4 py-2 rounded text-light-on-surface font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('join')}
                className="inline-flex items-center justify-center px-6 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 active:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Join
              </button>
            </>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="sm:hidden flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center w-11 h-11 rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex items-center justify-center w-11 h-11 rounded text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary shrink-0 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="sm:hidden border-t border-light-outline-variant bg-light-surface-container-lowest px-5 py-4 flex flex-col gap-3">
          <nav aria-label="Mobile navigation" className="flex flex-col">
            {navItems.map((item) => (
              <a
                key={item.label}
                href={`#${item.target}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.target);
                }}
                className="py-3 font-label text-label-lg text-light-on-surface-variant hover:text-light-primary border-b border-light-outline-variant/60 last:border-b-0"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="pt-2 flex flex-col gap-2">
            {user ? (
              isAdmin && onOpenAdminConsole ? (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAdminConsole();
                    }}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Admin Console{reviewCount > 0 ? ` (${reviewCount})` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenActivity();
                    }}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg"
                  >
                    <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>My Activity &amp; Account</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenActivity();
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg"
                >
                  {isAdmin ? (
                    <ShieldCheck className="w-4 h-4 text-light-primary" aria-hidden="true" />
                  ) : (
                    <ClipboardList className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {isAdmin ? 'Admin' : user.organization} ({reservedCount + reviewCount})
                  </span>
                </button>
              )
            ) : (
              <div className="flex flex-col gap-2">
                {(reservedCount > 0 || reviewCount > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenActivity();
                    }}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg"
                  >
                    <ClipboardList className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {reviewCount > 0 ? `Review queue (${reviewCount})` : `Pickups (${reservedCount})`}
                    </span>
                  </button>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAuth('signin');
                    }}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded border border-light-outline-variant text-light-on-surface font-label text-label-lg"
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAuth('join');
                    }}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                  >
                    Join
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
