'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './icon';

export interface NavLink {
  href: string;
  label: string;
  icon: IconName;
}

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function TopNav({ links }: { links: NavLink[] }) {
  const path = usePathname();
  return (
    <nav className="topnav" aria-label="Navigation principale">
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={isActive(path, l.href) ? 'page' : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function TabBar({ links }: { links: NavLink[] }) {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Navigation" style={{ gridTemplateColumns: `repeat(${links.length}, 1fr)` }}>
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={isActive(path, l.href) ? 'page' : undefined}>
          <Icon name={l.icon} />
          <span>{l.label}</span>
        </Link>
      ))}
    </nav>
  );
}
