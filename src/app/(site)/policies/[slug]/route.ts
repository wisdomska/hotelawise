// /policies/<slug>: one published policy document (D-77). PDFs open in the browser; Word files download.
import { fromBase64, policyFile } from '@/server/admin/policies';
import { db } from '@/server/platform/db';

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!/^[a-z0-9-]{1,70}$/.test(slug)) return new Response('Not found', { status: 404 });
  const f = await policyFile(await db(), slug);
  if (!f) return new Response('Not found', { status: 404 });
  const pdf = f.contentType === 'application/pdf';
  const name = f.fileName.replace(/"/g, '');
  return new Response(fromBase64(f.data), {
    headers: {
      'content-type': f.contentType,
      'content-disposition': `${pdf ? 'inline' : 'attachment'}; filename="${name}"`,
      'cache-control': 'public, max-age=300',
      'last-modified': new Date(f.updatedAt).toUTCString(),
    },
  });
}
