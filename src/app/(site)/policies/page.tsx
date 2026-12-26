// Policies (D-77): the documents staff upload in Content › Policies.
import type { Metadata } from 'next';
import { Icon } from '@/components/ui/icon';
import { getSiteData } from '@/server/content/site-data';

export const metadata: Metadata = {
  title: 'Policies',
  description: 'Hotel A-Wise policies: bookings, cancellations, house rules and more, to read or download.',
  alternates: { canonical: '/policies' },
};

// Admin edits purge by tag at once; the timer only refreshes the "free tonight" badges.
// Six hours keeps Workers KV writes well under the free 1,000 a day (D-85).
export const revalidate = 21_600;

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const kind = (name: string) => (name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Word');
const updated = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Africa/Accra', day: 'numeric', month: 'short', year: 'numeric' });

export default async function PoliciesPage() {
  const data = await getSiteData();
  return (
    <main id="main" style={{ paddingTop: 84 }}>
      <section data-screen-label="Policies" style={{ padding: 'calc(var(--sy) * 0.6) var(--pad) var(--sy)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'flex-start', marginBottom: 32 }}>
          <h1
            style={{
              margin: 0,
              fontFamily: 'var(--font-serif)',
              fontWeight: 400,
              fontSize: 'var(--h1)',
              lineHeight: 0.95,
              letterSpacing: '-0.05em',
            }}
          >
            Policies<em style={{ fontWeight: 300 }}>.</em>
          </h1>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: 'rgba(0,0,58,0.72)', maxWidth: 620 }}>
            The rules for staying, booking and hiring with us. Open one to read it, or save a copy.
          </p>
        </div>
        {data.policies.length === 0 ? (
          <p style={{ fontSize: 16, color: 'rgba(0,0,58,0.72)' }}>
            Our policy documents will be here soon. Ask us anything in the meantime.
          </p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', maxWidth: 860 }}>
            {data.policies.map((p) => (
              <li key={p.slug} style={{ borderTop: '1px solid rgba(0,0,99,0.14)' }}>
                <a
                  href={`/policies/${p.slug}`}
                  target="_blank"
                  rel="noopener"
                  style={{ display: 'flex', gap: 18, alignItems: 'center', padding: '22px 0', color: '#00003A', textDecoration: 'none' }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      flex: 'none',
                      width: 44,
                      height: 44,
                      borderRadius: 10,
                      background: '#F6E2B3',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#000063',
                    }}
                  >
                    <Icon name="file" size={20} />
                  </span>
                  <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <span style={{ fontFamily: 'var(--font-serif)', fontSize: 24, letterSpacing: '-0.03em' }}>{p.title}</span>
                    {p.description && <span style={{ fontSize: 15, lineHeight: 1.5, color: 'rgba(0,0,58,0.72)' }}>{p.description}</span>}
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'rgba(0,0,58,0.6)' }}>
                      {kind(p.fileName)} · {kb(p.size)} · Updated {updated(p.updatedAt)}
                    </span>
                  </span>
                  <span style={{ flex: 'none', fontSize: 15, textDecoration: 'underline', textUnderlineOffset: 4 }}>Open</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
