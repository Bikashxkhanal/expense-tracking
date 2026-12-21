import { NextRequest } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { UserModel } from '@/models';
import { getSpendingDistribution } from '@/services/analytics';

const querySchema = z.object({ range: z.enum(['lastWeek', 'thisWeek', 'lastMonth', 'thisMonth']) });
export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const { range } = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
    await connectDB();
    const user = await UserModel.findById(session.userId).select('preferences.weekStart').lean();
    return jsonOk(await getSpendingDistribution(session.userId, range, user?.preferences?.weekStart ?? 'sunday'));
  } catch (error) { return handleApiError(error); }
}
