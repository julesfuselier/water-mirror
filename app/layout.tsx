import '@fontsource-variable/inter';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: { default: 'Water Mirror', template: '%s · Water Mirror' },
  description: 'On ne réduit que ce qu’on voit. Le boîtier qui rend chaque douche visible.',
  icons: { icon: '/img/favicon.png', apple: '/img/logo-mark.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f7fb' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

// Applique les préférences d'affichage avant le premier rendu (pas de flash de thème).
const prefsScript = `(function(){var d=document.documentElement,p={};try{p=JSON.parse(localStorage.getItem('wm_prefs'))||{}}catch(e){}d.dataset.theme=p.theme||'light';d.dataset.text=p.text||'m';if(p.cvd)d.dataset.cvd='on';if(p.dys){d.dataset.dys='on';var l=document.createElement('link');l.rel='stylesheet';l.id='font-lexend';l.href='https://fonts.googleapis.com/css2?family=Lexend:wght@400..700&display=swap';document.head.appendChild(l)}if(p.motion)d.dataset.motion='reduce';if(p.contrast)d.dataset.contrast='more'})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prefsScript }} />
      </head>
      <body>
        <a className="skip-link" href="#contenu">
          Aller au contenu
        </a>
        {children}
      </body>
    </html>
  );
}
