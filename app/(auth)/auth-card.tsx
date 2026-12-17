import type { ReactNode } from 'react';

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main id="contenu" className="auth-page">
      <section className="card auth-card">
        <header>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/logo-mark.png" alt="" width={34} height={40} />
          <h1 className="title-2">{title}</h1>
          {subtitle ? <p className="secondary">{subtitle}</p> : null}
        </header>
        {children}
      </section>
    </main>
  );
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export const param = (sp: Record<string, string | string[] | undefined>, k: string) => {
  const v = sp[k];
  return typeof v === 'string' ? v : undefined;
};
