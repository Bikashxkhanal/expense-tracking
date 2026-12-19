import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { loginSchema } from '@/lib/validators';
import { setSessionCookie, signSessionToken, verifyPassword } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { UserModel } from '@/models';
import { ensureIncomeCredits } from '@/services/income';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rl = checkRateLimit(`login:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      const res = jsonError(
        'RATE_LIMITED',
        'Too many sign-in attempts. Please wait a minute and try again.',
        429
      );
      res.headers.set('Retry-After', String(rl.retryAfterSeconds));
      return res;
    }

    const body = await req.json();
    const parsed = loginSchema.parse(body);

    await connectDB();

    const user = await UserModel.findOne({ email: parsed.email }).select('+passwordHash');
    if (!user) {
      return jsonError('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      return jsonError('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
    }

    // Run idempotent auto-credit catch-up on login
    await ensureIncomeCredits(String(user._id));

    const token = await signSessionToken({ userId: String(user._id), email: user.email });
    const res = jsonOk({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        onboardingDismissed: user.onboardingDismissed,
      },
    });
    setSessionCookie(res, token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
