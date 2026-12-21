import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { parseBsDateKey } from '@/lib/bsDate';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { getHoldings } from '@/services/balance';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const key = req.nextUrl.searchParams.get('asOf');
    const asOf = key ? parseBsDateKey(key) : undefined;
    if (key && !asOf) return jsonError('VALIDATION_ERROR', 'asOf must be a valid BS date in y-m-d format.', 400);
    await connectDB();
    return jsonOk(await getHoldings(session.userId, asOf ?? undefined));
  } catch (error) {
    return handleApiError(error);
  }
}
