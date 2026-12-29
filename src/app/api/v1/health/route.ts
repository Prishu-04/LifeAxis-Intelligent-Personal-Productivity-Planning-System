import { healthResponse } from '@/lib/server/health';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(healthResponse.parse({
    data: { status: 'ok', api_version: 'v1' },
    request_id: crypto.randomUUID(),
  }), { headers: { 'Cache-Control': 'no-store' } });
}
