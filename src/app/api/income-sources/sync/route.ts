import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { ensureIncomeCredits } from '@/services/income';

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    await connectDB();
    const result = await ensureIncomeCredits(session.userId);
    return jsonOk({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
