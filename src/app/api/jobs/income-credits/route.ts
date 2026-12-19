import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { ensureIncomeCreditsForAllUsers } from '@/services/income';

function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) {
      return jsonError('MISCONFIGURED', 'CRON_SECRET is not configured.', 500);
    }

    const authHeader = req.headers.get('authorization') ?? '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerSecret = req.headers.get('x-cron-secret') ?? '';
    const provided = bearerToken || headerSecret;

    if (!provided || !constantTimeEqual(provided, cronSecret)) {
      return jsonError('UNAUTHORIZED', 'Invalid cron secret.', 401);
    }

    await connectDB();
    const result = await ensureIncomeCreditsForAllUsers();
    return jsonOk({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
