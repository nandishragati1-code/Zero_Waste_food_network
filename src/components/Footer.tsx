import { Leaf } from 'lucide-react';
import { InfoDocKey } from '../types/network';

interface FooterProps {
  onNavigateSection: (id: string) => void;
  onOpenInfo: (key: InfoDocKey) => void;
}

export function Footer({ onNavigateSection, onOpenInfo }: FooterProps) {
  return (
    <footer className="bg-light-surface-container-lowest border-t border-light-outline-variant">
      <div className="max-w-7xl mx-auto px-5 sm:px-page-margin py-gutter-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
        >
          <Leaf className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
          <span className="font-headline text-title-lg text-light-primary">
            Zero Waste Food Network
          </span>
        </a>

        <div className="flex flex-wrap items-center gap-gutter-lg">
          <button
            type="button"
            onClick={() => onNavigateSection('surplus-board')}
            className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer"
          >
            Live Surplus
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('donor-guidelines')}
            className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer"
          >
            Donor Guidelines
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('ngo-verification')}
            className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer"
          >
            NGO Verification
          </button>
          <button
            type="button"
            onClick={() => onOpenInfo('food-safety')}
            className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer"
          >
            Food Safety Standards
          </button>
        </div>

        <p className="font-body text-body-sm text-light-on-surface-variant">
          © 2026 Zero Waste Food Network
        </p>
      </div>
    </footer>
  );
}
