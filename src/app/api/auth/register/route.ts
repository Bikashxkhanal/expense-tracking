import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { registerSchema } from '@/lib/validators';
import { hashPassword, setSessionCookie, signSessionToken } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { UserModel } from '@/models';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rl = checkRateLimit(`register:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      const res = jsonError(
        'RATE_LIMITED',
        'Too many attempts. Please wait a minute and try again.',
        429
      );
      res.headers.set('Retry-After', String(rl.retryAfterSeconds));
      return res;
    }

    const body = await req.json();
    const parsed = registerSchema.parse(body);

    await connectDB();

    const existing = await UserModel.findOne({ email: parsed.email }).select('_id').lean();
    if (existing) {
      return jsonError('EMAIL_IN_USE', 'An account with this email already exists.', 409);
    }

    const passwordHash = await hashPassword(parsed.password);
    const user = await UserModel.create({
      name: parsed.name,
      email: parsed.email,
      passwordHash,
    });

    const token = await signSessionToken({ userId: String(user._id), email: user.email });
    const res = jsonOk(
      {
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          preferences: user.preferences,
          onboardingDismissed: user.onboardingDismissed,
        },
      },
      201
    );
    setSessionCookie(res, token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
