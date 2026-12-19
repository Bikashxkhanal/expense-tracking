import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { copyBudgetsSchema } from '@/lib/validators';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { copyBudgetsBetweenMonths } from '@/services/budget';

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const body = await req.json();
    const parsed = copyBudgetsSchema.parse(body);

    await connectDB();
    const copiedCount = await copyBudgetsBetweenMonths(
      session.userId,
      parsed.from,
      parsed.to,
      parsed.overwrite
    );

    return jsonOk({ ok: true, copiedCount });
  } catch (err) {
    return handleApiError(err);
  }
}
