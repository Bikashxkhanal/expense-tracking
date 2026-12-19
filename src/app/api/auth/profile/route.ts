import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { updateProfileSchema } from '@/lib/validators';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { UserModel } from '@/models';

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const body = await req.json();
    const parsed = updateProfileSchema.parse(body);

    await connectDB();
    const user = await UserModel.findById(session.userId);
    if (!user) {
      return jsonError('NOT_FOUND', 'User not found.', 404);
    }

    if (parsed.name !== undefined) user.name = parsed.name;
    if (parsed.onboardingDismissed !== undefined) {
      user.onboardingDismissed = parsed.onboardingDismissed;
    }
    if (parsed.preferences) {
      user.preferences = {
        ...user.preferences,
        ...Object.fromEntries(
          Object.entries(parsed.preferences).filter(([, v]) => v !== undefined)
        ),
      };
    }

    await user.save();

    return jsonOk({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        onboardingDismissed: user.onboardingDismissed,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
