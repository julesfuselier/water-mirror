import type { ReactNode } from 'react';
import { AppShell, B2B_LINKS } from '@/components/app-shell';
import '@/components/pro/pro.css';
import { requireAccount } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export default async function B2bLayout({ children }: { children: ReactNode }) {
  const account = await requireAccount(['MANAGER', 'ADMIN'], '/b2b/overview');
  return (
    <AppShell links={B2B_LINKS} home="/b2b/overview" userName={account.display_name}>
      <div className="pro">{children}</div>
    </AppShell>
  );
}
