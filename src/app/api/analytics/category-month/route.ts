import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { todayBs } from '@/lib/bsDate';
import { parseYearMonthParams } from '@/lib/validators';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { isValidObjectId } from '@/lib/utils';
import { getAnalyticsCategoryMonth } from '@/services/analytics';
import { ensureBudgetsForMonth } from '@/services/budget';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const today = todayBs();
    const ym = parseYearMonthParams(req.nextUrl.searchParams, { y: today.y, m: today.m });
    const rawAccountId = req.nextUrl.searchParams.get('accountId') ?? undefined;
    const accountId = rawAccountId && isValidObjectId(rawAccountId) ? rawAccountId : undefined;

    await connectDB();
    await ensureBudgetsForMonth(session.userId, ym.y, ym.m);
    const data = await getAnalyticsCategoryMonth(session.userId, ym.y, ym.m, accountId);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}
