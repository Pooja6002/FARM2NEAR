import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Mail,
  MapPin,
  RefreshCw,
  Server,
  ShieldCheck,
  Sprout,
  Store,
  ShoppingBasket,
  CreditCard,
  Image as ImageIcon,
  Compass,
  Languages,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fetchCapabilities, fetchHealth, fetchReadiness } from '../api/health';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { cn } from '../lib/utils';

function StatusBadge({
  tone,
  label,
}: {
  tone: 'green' | 'amber' | 'red' | 'neutral';
  label: string;
}) {
  const styles = {
    green: 'bg-farm-green-light text-farm-green-dark border-farm-green/25',
    amber: 'bg-accent-soft text-accent-deep border-accent/40',
    red: 'bg-red-50 text-red-700 border-red-200',
    neutral: 'bg-surface-muted text-ink-muted border-border-soft',
  };

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        styles[tone]
      )}
    >
      {tone === 'green' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
      {(tone === 'amber' || tone === 'red') && <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}
      {label}
    </span>
  );
}

export function HomeShellPage() {
  const { t } = useTranslation();

  const healthQuery = useQuery({
    queryKey: ['system', 'health'],
    queryFn: fetchHealth,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const readinessQuery = useQuery({
    queryKey: ['system', 'ready'],
    queryFn: fetchReadiness,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const capabilitiesQuery = useQuery({
    queryKey: ['system', 'capabilities'],
    queryFn: fetchCapabilities,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const isRefreshing =
    healthQuery.isFetching || readinessQuery.isFetching || capabilitiesQuery.isFetching;

  const handleRefresh = () => {
    void Promise.all([
      healthQuery.refetch(),
      readinessQuery.refetch(),
      capabilitiesQuery.refetch(),
    ]);
  };

  const defaultLat = capabilitiesQuery.data?.defaultCenter?.lat ?? Number(import.meta.env.VITE_DEFAULT_LAT || 13.0827);
  const defaultLng = capabilitiesQuery.data?.defaultCenter?.lng ?? Number(import.meta.env.VITE_DEFAULT_LNG || 80.2707);

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-border-soft bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-farm-green text-white shadow-sm">
              <Sprout className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-extrabold tracking-tight text-farm-green-dark">
                {t('brand.name')}
              </p>
              <p className="truncate text-xs font-medium text-ink-muted">{t('brand.tagline')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-soft bg-cream px-3 py-1.5 text-xs font-semibold text-ink">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-deep" aria-hidden="true" />
              <span>{t('location.default')}</span>
            </span>
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero */}
        <section className="overflow-hidden rounded-3xl border border-border-soft bg-surface p-6 shadow-sm sm:p-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <span className="inline-flex items-center gap-2 rounded-full bg-farm-green-light px-3 py-1 text-xs font-bold text-farm-green-dark">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('hero.badge')}
              </span>
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl">
                {t('hero.title')}
              </h1>
              <p className="text-base leading-relaxed text-ink-muted sm:text-lg">
                {t('hero.subtitle')}
              </p>
              <div className="rounded-2xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm text-ink">
                <span className="font-semibold text-accent-deep">Roadmap:</span>{' '}
                {t('hero.roadmapNote')}
              </div>
            </div>

            <div className="flex shrink-0 flex-col gap-3 rounded-2xl border border-border-soft bg-cream p-5 lg:w-72">
              <div className="flex items-center gap-2 text-sm font-bold text-farm-green-dark">
                <MapPin className="h-4 w-4 text-accent-deep" aria-hidden="true" />
                {t('location.default')}
              </div>
              <p className="text-xs font-medium text-ink-muted">
                {defaultLat.toFixed(4)}° N, {defaultLng.toFixed(4)}° E
              </p>
              <p className="rounded-xl bg-surface px-3 py-2 text-xs font-medium text-ink-muted border border-border-soft">
                {t('location.radiusHint')}
              </p>
            </div>
          </div>
        </section>

        {/* Live System & Integration Status */}
        <section aria-labelledby="status-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 id="status-heading" className="text-2xl font-bold tracking-tight text-ink">
                {t('status.heading')}
              </h2>
              <p className="text-sm text-ink-muted">{t('status.subheading')}</p>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-full bg-farm-green px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-farm-green-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={cn('h-4 w-4', isRefreshing && 'animate-spin')}
                aria-hidden="true"
              />
              {t('status.refresh')}
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* API Server Card */}
            <article className="rounded-2xl border border-border-soft bg-surface p-5 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-farm-green-light p-2.5 text-farm-green">
                    <Server className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-bold text-ink">{t('status.apiTitle')}</h3>
                    <p className="text-xs text-ink-muted">GET /api/v1/health</p>
                  </div>
                </div>
                {healthQuery.isLoading ? (
                  <StatusBadge tone="neutral" label={t('status.loading')} />
                ) : healthQuery.isError ? (
                  <StatusBadge tone="red" label={t('status.offline')} />
                ) : (
                  <StatusBadge tone="green" label={t('status.online')} />
                )}
              </div>
              {healthQuery.isError && (
                <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                  {t('status.unreachable')} — {t('status.unreachableHint')}
                </p>
              )}
              {healthQuery.data && (
                <p className="mt-3 text-xs text-ink-muted">
                  Status: <span className="font-semibold text-ink">{healthQuery.data.status}</span>
                  {healthQuery.data.environment && ` · Env: ${healthQuery.data.environment}`}
                </p>
              )}
            </article>

            {/* PostgreSQL Readiness Card */}
            <article className="rounded-2xl border border-border-soft bg-surface p-5 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-farm-green-light p-2.5 text-farm-green">
                    <Database className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-bold text-ink">{t('status.dbTitle')}</h3>
                    <p className="text-xs text-ink-muted">GET /api/v1/health/ready</p>
                  </div>
                </div>
                {readinessQuery.isLoading ? (
                  <StatusBadge tone="neutral" label={t('status.loading')} />
                ) : readinessQuery.isError ? (
                  <StatusBadge tone="red" label={t('status.offline')} />
                ) : readinessQuery.data?.ready ? (
                  <StatusBadge tone="green" label={t('status.ready')} />
                ) : (
                  <StatusBadge tone="amber" label={t('status.notReady')} />
                )}
              </div>
              {readinessQuery.isError && (
                <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                  {t('status.unreachable')}
                </p>
              )}
              {readinessQuery.data && !readinessQuery.data.ready && (
                <p className="mt-3 rounded-xl bg-accent-soft px-3 py-2 text-xs text-accent-deep">
                  {readinessQuery.data.message || 'Database not yet migrated or unreachable.'}
                </p>
              )}
              {readinessQuery.data?.ready && (
                <p className="mt-3 text-xs text-ink-muted">
                  Database: <span className="font-semibold text-ink">{readinessQuery.data.database}</span>
                </p>
              )}
            </article>
          </div>

          {/* External Integrations Capabilities */}
          <article className="rounded-2xl border border-border-soft bg-surface p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-ink">{t('status.integrationsTitle')}</h3>
              <span className="text-xs text-ink-muted">GET /api/v1/health/capabilities</span>
            </div>

            {capabilitiesQuery.isLoading && (
              <p className="text-sm text-ink-muted">{t('status.loading')}</p>
            )}

            {capabilitiesQuery.isError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {t('status.unreachable')} — {t('status.unreachableHint')}
              </div>
            )}

            {capabilitiesQuery.data && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {/* Razorpay */}
                <div className="rounded-xl border border-border-soft bg-cream/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <CreditCard className="h-4 w-4 text-farm-green" aria-hidden="true" />
                      {t('status.razorpay')}
                    </span>
                    <StatusBadge
                      tone={capabilitiesQuery.data.razorpayConfigured ? 'amber' : 'neutral'}
                      label={
                        capabilitiesQuery.data.razorpayConfigured
                          ? capabilitiesQuery.data.razorpayMode === 'test'
                            ? t('status.testMode')
                            : capabilitiesQuery.data.razorpayMode
                          : t('status.unconfigured')
                      }
                    />
                  </div>
                  {!capabilitiesQuery.data.razorpayConfigured && (
                    <p className="mt-2 text-xs text-ink-muted">
                      {t('status.razorpayUnconfiguredHint')}
                    </p>
                  )}
                </div>

                {/* Cloudinary */}
                <div className="rounded-xl border border-border-soft bg-cream/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <ImageIcon className="h-4 w-4 text-farm-green" aria-hidden="true" />
                      {t('status.cloudinary')}
                    </span>
                    <StatusBadge
                      tone={capabilitiesQuery.data.cloudinaryConfigured ? 'green' : 'neutral'}
                      label={
                        capabilitiesQuery.data.cloudinaryConfigured
                          ? t('status.configured')
                          : t('status.unconfigured')
                      }
                    />
                  </div>
                  {!capabilitiesQuery.data.cloudinaryConfigured && (
                    <p className="mt-2 text-xs text-ink-muted">
                      {t('status.cloudinaryUnconfiguredHint')}
                    </p>
                  )}
                </div>

                {/* SMTP */}
                <div className="rounded-xl border border-border-soft bg-cream/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <Mail className="h-4 w-4 text-farm-green" aria-hidden="true" />
                      {t('status.smtp')}
                    </span>
                    <StatusBadge
                      tone={capabilitiesQuery.data.smtpConfigured ? 'green' : 'neutral'}
                      label={
                        capabilitiesQuery.data.smtpConfigured
                          ? t('status.configured')
                          : t('status.unconfigured')
                      }
                    />
                  </div>
                </div>

                {/* Geocoding */}
                <div className="rounded-xl border border-border-soft bg-cream/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <Compass className="h-4 w-4 text-farm-green" aria-hidden="true" />
                      {t('status.geocoding')}
                    </span>
                    <StatusBadge
                      tone={capabilitiesQuery.data.geocodingEnabled ? 'green' : 'neutral'}
                      label={
                        capabilitiesQuery.data.geocodingEnabled
                          ? t('status.enabled')
                          : t('status.disabled')
                      }
                    />
                  </div>
                </div>

                {/* Languages */}
                <div className="rounded-xl border border-border-soft bg-cream/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <Languages className="h-4 w-4 text-farm-green" aria-hidden="true" />
                      {t('status.languages')}
                    </span>
                    <StatusBadge
                      tone="green"
                      label={capabilitiesQuery.data.languages.map((l) => l.toUpperCase()).join(' / ')}
                    />
                  </div>
                </div>
              </div>
            )}
          </article>
        </section>

        {/* Role Overview */}
        <section aria-labelledby="roles-heading" className="space-y-4">
          <h2 id="roles-heading" className="text-2xl font-bold tracking-tight text-ink">
            {t('roles.heading')}
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            <article className="rounded-2xl border border-border-soft bg-surface p-5 shadow-xs">
              <div className="mb-3 inline-flex rounded-xl bg-farm-green-light p-2.5 text-farm-green">
                <Sprout className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-ink">{t('roles.farmer')}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {t('roles.farmerDesc')}
              </p>
            </article>
            <article className="rounded-2xl border border-border-soft bg-surface p-5 shadow-xs">
              <div className="mb-3 inline-flex rounded-xl bg-accent-soft p-2.5 text-accent-deep">
                <Store className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-ink">{t('roles.wholesaler')}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {t('roles.wholesalerDesc')}
              </p>
            </article>
            <article className="rounded-2xl border border-border-soft bg-surface p-5 shadow-xs">
              <div className="mb-3 inline-flex rounded-xl bg-farm-green-light p-2.5 text-farm-green">
                <ShoppingBasket className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-ink">{t('roles.consumer')}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {t('roles.consumerDesc')}
              </p>
            </article>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-soft bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-ink-muted sm:px-6">
          <span className="font-semibold text-farm-green-dark">
            {t('brand.name')} — {t('brand.tagline')}
          </span>
          <span>{t('footer.note')}</span>
        </div>
      </footer>
    </div>
  );
}
