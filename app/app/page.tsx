import { redirect } from 'next/navigation';
import { homeFor, requireAccount } from '@/lib/server/auth';

export default async function AppIndex() {
  const account = await requireAccount();
  redirect(account.site_id || account.role !== 'MEMBER' ? homeFor(account.role) : '/app/device/pair');
}
