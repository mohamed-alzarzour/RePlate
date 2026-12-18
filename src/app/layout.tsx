import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/presentation/components/layout';
import { auth } from '@/lib/auth';
import { Providers } from './providers';
import { SupportButtonWrapper } from '@/presentation/components/layout/SupportButtonWrapper';
import { getSiteUrl } from '@/lib/seo';
import { NextSSRPlugin } from '@uploadthing/react/next-ssr-plugin';
import { extractRouterConfig } from 'uploadthing/server';
import { ourFileRouter } from '@/app/api/uploadthing/core';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'RePlate — Food Delivery & Nightly Food Rescue',
    template: '%s | RePlate',
  },
  description:
    'Order fresh meals from local Turkish restaurants or rescue surplus food every night at up to 70% off with RePlate.',
  keywords: [
    'RePlate',
    'food delivery',
    'nightly food rescue',
    'surplus food',
    'Karabük food delivery',
    'Turkey restaurant ordering',
    'reduce food waste',
  ],
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'RePlate',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'RePlate',
    title: 'RePlate — Food Delivery & Nightly Food Rescue',
    description:
      'Discover local restaurants, customize dishes, track live deliveries, and rescue delicious surplus food every night.',
    url: siteUrl,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'RePlate — Food Delivery & Nightly Food Rescue',
    description:
      'Local food delivery & Nightly Food Rescue platform reducing surplus food waste.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

// WCAG 2.1 AA compliant viewport — allows pinch-to-zoom (no maximumScale/userScalable lock)
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#22c55e',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('replate-theme')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}else{document.documentElement.classList.remove('dark');document.documentElement.style.colorScheme='light';}}catch(e){}})();`,
          }}
        />
      </head>
      <body className={`${inter.variable} font-sans antialiased`}>
        <NextSSRPlugin routerConfig={extractRouterConfig(ourFileRouter)} />
        <Providers session={session}>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:bg-green-600 focus:text-white focus:rounded-xl focus:font-semibold focus:shadow-lg"
          >
            Skip to main content
          </a>
          <Navbar user={session?.user || null} />
          <div id="main-content">{children}</div>
          <SupportButtonWrapper />
        </Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
