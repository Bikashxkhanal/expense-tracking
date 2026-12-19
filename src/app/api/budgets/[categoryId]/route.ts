import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { todayBs } from '@/lib/bsDate';
import { parseYearMonthParams } from '@/lib/validators';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { isValidObjectId } from '@/lib/utils';
import { BudgetModel } from '@/models';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ categoryId: string }> }
) {
  try {
    const session = await requireAuth(req);
    const { categoryId } = await context.params;
    if (!isValidObjectId(categoryId)) {
      return jsonError('INVALID_ID', 'Invalid category ID.', 400);
    }
    const today = todayBs();
    const ym = parseYearMonthParams(req.nextUrl.searchParams, { y: today.y, m: today.m });
    await connectDB();
    const result = await BudgetModel.deleteOne({
      userId: new mongoose.Types.ObjectId(session.userId),
      categoryId: new mongoose.Types.ObjectId(categoryId),
      'bs.y': ym.y,
      'bs.m': ym.m,
    });
    return jsonOk({ ok: true, deleted: result.deletedCount === 1 });
  } catch (err) {
    return handleApiError(err);
  }
}
