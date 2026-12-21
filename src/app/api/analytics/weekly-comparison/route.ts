import { NextRequest } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { UserModel } from '@/models';
import { getWeeklyComparison } from '@/services/analytics';

const querySchema = z.object({ weeks: z.coerce.number().int().min(1).max(52).default(8) });
export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const { weeks } = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
    await connectDB();
    const user = await UserModel.findById(session.userId).select('preferences.weekStart').lean();
    return jsonOk(await getWeeklyComparison(session.userId, weeks, user?.preferences?.weekStart ?? 'sunday'));
  } catch (error) { return handleApiError(error); }
}
