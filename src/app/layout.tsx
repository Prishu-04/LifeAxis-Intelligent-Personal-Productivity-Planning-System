import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import { AppShell } from '@/components/shell';
import './globals.css';
import './workspace.css';
import './local.css';
import './dashboard.css';

export const metadata = { title: 'LifeAxis', manifest: '/manifest.webmanifest', icons: { icon: '/lifeaxis-192.png', apple: '/lifeaxis-192.png' }, robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en-IN" suppressHydrationWarning><head>
    <script dangerouslySetInnerHTML={{__html:`(()=>{
      const root=document.documentElement.dataset;
      let theme;
      try{theme=localStorage.getItem('lifeaxis.theme');root.motion=localStorage.getItem('lifeaxis.motion')==='reduce'?'reduce':'system'}catch{}
      root.preference=theme==='dark'||theme==='light'?theme:'system';
      root.theme=root.preference==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):theme;
    })()`}} />
  </head><body>
    <AppShell>{children}</AppShell>
  </body></html>;
}
