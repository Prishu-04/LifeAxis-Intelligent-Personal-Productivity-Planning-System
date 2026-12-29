import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import { AppShell } from '@/components/shell';
import './globals.css';
import './workspace.css';
import './local.css';
import '@fullcalendar/core/index.css';
import '@fullcalendar/daygrid/index.css';
import '@fullcalendar/timegrid/index.css';

export const metadata = { title: 'LifeAxis', manifest: '/manifest.webmanifest', icons: { icon: '/lifeaxis-192.png', apple: '/lifeaxis-192.png' }, robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en-IN" suppressHydrationWarning><body>
    <script>{`try{if(localStorage.getItem('lifeaxis.theme')==='light')document.documentElement.dataset.theme='light'}catch{}`}</script>
    <AppShell>{children}</AppShell>
  </body></html>;
}
