import { useEffect } from 'react';
import { X } from 'lucide-react';
import { InfoDocKey } from '../types/network';
import { INFO_DOCS } from '../data/seedData';

interface InfoDialogProps {
  docKey: InfoDocKey | null;
  onClose: () => void;
}

export function InfoDialog({ docKey, onClose }: InfoDialogProps) {
  useEffect(() => {
    if (!docKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [docKey, onClose]);

  if (!docKey) return null;
  const doc = INFO_DOCS[docKey];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter bg-light-surface-container-lowest border border-light-outline-variant rounded-lg w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden">
        <header className="px-6 py-5 border-b border-light-outline-variant flex items-start justify-between gap-4">
          <div>
            <h2
              id="info-dialog-title"
              className="font-headline text-headline-md text-light-on-surface"
            >
              {doc.title}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
              {doc.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex items-center justify-center w-10 h-10 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="overflow-y-auto px-6 py-5 flex flex-col gap-5">
          {doc.sections.map((section) => (
            <div key={section.heading} className="flex flex-col gap-1">
              <h3 className="font-title text-title-md text-light-primary">
                {section.heading}
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {section.body}
              </p>
            </div>
          ))}
        </div>

        <footer className="px-6 py-4 border-t border-light-outline-variant flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
          >
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
