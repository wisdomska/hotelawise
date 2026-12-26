// Titles: Cormorant Garamond (DECISIONS D-07). The "Hotel A-Wise" wordmark: Arial Rounded MT
// Bold where the visitor has it (it can't be hosted for free), else Nunito Bold, the closest
// free rounded face (D-67). Geist (UI) and Geist Mono (codes, times, prices, labels).
import { Cormorant_Garamond, Geist, Geist_Mono, Nunito } from 'next/font/google';

export const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
  display: 'swap',
});
export const rounded = Nunito({ subsets: ['latin'], weight: ['700'], variable: '--font-rounded', display: 'swap' });
export const geist = Geist({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-geist', display: 'swap' });
export const geistMono = Geist_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-geist-mono', display: 'swap' });
