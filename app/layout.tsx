import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AppNav } from '@/components/app-nav';
import { AuthProvider } from '@/lib/auth-context';
import { Toaster } from '@/components/ui/toaster';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Vidhata Finance — AI Loan Forecasting',
  description:
    'Loan forecasting and lender matching engine for Indian banks, NBFCs and housing finance companies.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <AuthProvider>
          <div className="min-h-screen bg-slate-50">
            <AppNav />
            <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
              {children}
            </main>
            <footer className="border-t bg-white py-6">
              <div className="mx-auto max-w-7xl px-4 text-center text-xs text-muted-foreground sm:px-6">
                Vidhata Finance is a Direct Selling Agent. This platform forecasts
                lender suitability based on published policies — it is not a loan
                approval or guarantee. Final decisions rest solely with the lender.
              </div>
            </footer>
          </div>
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
