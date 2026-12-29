import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import { AppShell } from '@/components/shell';
import './globals.css';
import './workspace.css';

export const metadata = { title: 'LifeAxis', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en-IN" suppressHydrationWarning><body>
    <script>{`try{if(localStorage.getItem('lifeaxis.theme')==='light')document.documentElement.dataset.theme='light'}catch{}`}</script>
    <AppShell>{children}</AppShell>
  </body></html>;
}
