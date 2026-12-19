import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { BS_MAX_YEAR, BS_MIN_YEAR, BsDateRangeError, todayBs } from '@/lib/bsDate';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { isValidObjectId } from '@/lib/utils';
import { getAnalyticsMonthlyTrend } from '@/services/analytics';
import { ensureBudgetsForMonth } from '@/services/budget';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const today = todayBs();
    const rawY = req.nextUrl.searchParams.get('y');
    const y = rawY ? Number(rawY) : today.y;
    if (!Number.isInteger(y) || y < BS_MIN_YEAR || y > BS_MAX_YEAR) {
      throw new BsDateRangeError(
        `BS year ${y} is out of supported range (${BS_MIN_YEAR}–${BS_MAX_YEAR}).`
      );
    }

    const rawAccountId = req.nextUrl.searchParams.get('accountId') ?? undefined;
    const accountId = rawAccountId && isValidObjectId(rawAccountId) ? rawAccountId : undefined;

    await connectDB();
    // The year chart opens all twelve months at once; materialize repeating
    // budgets in calendar order so later months inherit the preceding month.
    for (let m = 1; m <= 12; m += 1) {
      await ensureBudgetsForMonth(session.userId, y, m);
    }
    const data = await getAnalyticsMonthlyTrend(session.userId, y, accountId);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}
