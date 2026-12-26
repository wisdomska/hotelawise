// Titles and the wordmark: Arial Rounded MT Bold where the visitor has it (it ships with
// macOS and Microsoft Office but can't be hosted for free), else Nunito, the closest free
// rounded face, served from the site (D-67). Geist (UI) and Geist Mono (codes, times, prices).
import { Geist, Geist_Mono, Nunito } from 'next/font/google';

export const rounded = Nunito({
  subsets: ['latin'],
  weight: ['700'],
  style: ['normal', 'italic'],
  variable: '--font-rounded',
  display: 'swap',
});
export const geist = Geist({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-geist', display: 'swap' });
export const geistMono = Geist_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-geist-mono', display: 'swap' });
