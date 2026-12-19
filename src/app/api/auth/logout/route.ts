import { clearSessionCookie } from '@/lib/auth';
import { jsonOk } from '@/lib/apiResponse';

export async function POST() {
  const res = jsonOk({ ok: true });
  clearSessionCookie(res);
  return res;
}
