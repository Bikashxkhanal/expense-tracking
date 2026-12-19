import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { UserModel } from '@/models';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    await connectDB();
    const user = await UserModel.findById(session.userId).lean();
    if (!user) {
      return jsonError('NOT_FOUND', 'User not found.', 404);
    }
    return jsonOk({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        onboardingDismissed: user.onboardingDismissed,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
