import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Water Mirror',
  description: 'On ne réduit que ce qu’on voit.',
  icons: { icon: '/img/favicon.png', apple: '/img/logo-mark.png' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
