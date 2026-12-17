import type { ReactNode } from 'react';
import { AppShell, ADMIN_LINKS } from '@/components/app-shell';
import '@/components/pro/pro.css';
import { requireAccount } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const account = await requireAccount(['ADMIN'], '/admin/fleet');
  return (
    <AppShell links={ADMIN_LINKS} home="/admin/fleet" userName={account.display_name}>
      <div className="pro">{children}</div>
    </AppShell>
  );
}
