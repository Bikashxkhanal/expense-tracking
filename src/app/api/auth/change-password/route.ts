import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { hashPassword, requireAuth, verifyPassword } from '@/lib/auth';
import { changePasswordSchema } from '@/lib/validators';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { UserModel } from '@/models';

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const body = await req.json();
    const parsed = changePasswordSchema.parse(body);

    await connectDB();
    const user = await UserModel.findById(session.userId).select('+passwordHash');
    if (!user) {
      return jsonError('NOT_FOUND', 'User not found.', 404);
    }

    const ok = await verifyPassword(parsed.currentPassword, user.passwordHash);
    if (!ok) {
      return jsonError('INVALID_PASSWORD', 'Current password is incorrect.', 400);
    }

    user.passwordHash = await hashPassword(parsed.newPassword);
    await user.save();

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
