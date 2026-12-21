import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n';
import { cn } from '../lib/utils';

const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'EN',
  ta: 'தமிழ்',
  hi: 'हिन्दी',
};

const LANGUAGE_ARIA: Record<SupportedLanguage, string> = {
  en: 'English',
  ta: 'Tamil',
  hi: 'Hindi',
};

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const current = (i18n.resolvedLanguage || i18n.language || 'en').slice(0, 2) as SupportedLanguage;

  return (
    <div
      className="inline-flex items-center gap-1 rounded-full border border-border-soft bg-surface p-1 shadow-xs"
      role="group"
      aria-label={t('language.label')}
    >
      <Globe className="ml-2 h-4 w-4 shrink-0 text-farm-green" aria-hidden="true" />
      {SUPPORTED_LANGUAGES.map((lng) => {
        const active = current === lng;
        return (
          <button
            key={lng}
            type="button"
            onClick={() => void i18n.changeLanguage(lng)}
            aria-pressed={active}
            aria-label={LANGUAGE_ARIA[lng]}
            className={cn(
              'min-w-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-farm-green',
              active
                ? 'bg-farm-green text-white shadow-xs'
                : 'text-ink-muted hover:bg-farm-green-light hover:text-farm-green-dark'
            )}
          >
            {LANGUAGE_LABELS[lng]}
          </button>
        );
      })}
    </div>
  );
}
