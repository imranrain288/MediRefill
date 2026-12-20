import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { HeartHandshake, Building2, ArrowRight, CheckCircle2 } from 'lucide-react';

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'landing' });

  const patientBullets = t.raw('patientBullets') as string[];
  const pharmacyBullets = t.raw('pharmacyBullets') as string[];

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 text-white p-8 sm:p-10 shadow-sm">
        <div className="max-w-3xl space-y-4">
          <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-medium tracking-wide">
            Nepal MVP · Asia/Kathmandu · AD &amp; वि.सं. (BS)
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
            {t('heroTitle')}
          </h1>
          <p className="text-brand-100 text-base sm:text-lg leading-relaxed">
            {t('heroSubtitle')}
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href={`/${locale}/patient`}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-brand-800 hover:bg-brand-50"
            >
              <span>{t('patientCta')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={`/${locale}/pharmacy`}
              className="inline-flex items-center gap-2 rounded-lg border border-white/40 bg-brand-800/40 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              <span>{t('pharmacyCta')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-brand-50 text-brand-700">
              <HeartHandshake className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">{t('patientCardTitle')}</h2>
          </div>
          <ul className="space-y-2.5 text-sm text-slate-700">
            {patientBullets.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-brand-600 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-700">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">{t('pharmacyCardTitle')}</h2>
          </div>
          <ul className="space-y-2.5 text-sm text-slate-700">
            {pharmacyBullets.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
