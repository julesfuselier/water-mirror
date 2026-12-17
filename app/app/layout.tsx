import type { ReactNode } from 'react';
import { AppShell, USER_LINKS } from '@/components/app-shell';
import { requireAccount } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export default async function UserSpaceLayout({ children }: { children: ReactNode }) {
  const account = await requireAccount(undefined, '/app/dashboard');
  return (
    <AppShell links={USER_LINKS} home="/app/dashboard" userName={account.display_name}>
      {children}
    </AppShell>
  );
}
