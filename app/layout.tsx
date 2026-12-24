import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/theme-provider';
import { AuthProvider } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { Toaster } from '@/components/ui/toaster';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  title: 'VITTVEDA — Enterprise Fintech Operating System for Indian DSA Loan Agencies',
  description: 'Modern fintech SaaS platform for Indian DSA agencies: lead CRM, automatic lead capture, AI loan eligibility matching, lender policy database, WhatsApp automation, team tracking, commission reconciliation, and business analytics.',
  icons: {
    icon: '/assets/aistudio/image_9b409e9f.png',
    apple: '/assets/aistudio/image_9b409e9f.png',
  },
  themeColor: '#0B3D2E',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${jakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans">
        <ThemeProvider>
          <AuthProvider>
            <AppShell>{children}</AppShell>
            <Toaster />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
