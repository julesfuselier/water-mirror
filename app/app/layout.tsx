import './ludique.css';
import type { ReactNode } from 'react';
import { AppShell, USER_LINKS } from '@/components/app-shell';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { ownProfile } from '@/lib/server/shop';

export const dynamic = 'force-dynamic';

export default async function UserSpaceLayout({ children }: { children: ReactNode }) {
  const account = await requireAccount(undefined, '/app/dashboard');
  // Mode Ludique (CDC §5.3): the playful skin follows the signed-in user's own profile
  const mode = (await ownProfile(getDb(), account))?.interface_mode;
  return (
    <div className="app-skin" data-interface={mode === 'LUDIQUE' ? 'ludique' : 'pro'}>
      <AppShell links={USER_LINKS} home="/app/dashboard" userName={account.display_name}>
        {children}
      </AppShell>
    </div>
  );
}
