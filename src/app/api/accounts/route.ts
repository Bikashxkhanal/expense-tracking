import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { createAccountSchema } from '@/lib/validators';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { AccountModel } from '@/models';
import { getAccountsWithBalances } from '@/services/account';
import mongoose from 'mongoose';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';
    await connectDB();
    const accounts = await getAccountsWithBalances(session.userId, { includeArchived });
    return jsonOk({ accounts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const body = await req.json();
    const parsed = createAccountSchema.parse(body);

    await connectDB();
    const uid = new mongoose.Types.ObjectId(session.userId);
    const count = await AccountModel.countDocuments({ userId: uid });

    const account = await AccountModel.create({
      userId: uid,
      name: parsed.name,
      type: parsed.type,
      openingBalance: parsed.openingBalance,
      color: parsed.color,
      archived: parsed.archived ?? false,
      sortOrder: count,
    });

    return jsonOk(
      {
        account: {
          _id: String(account._id),
          name: account.name,
          type: account.type,
          openingBalance: account.openingBalance,
          color: account.color,
          sortOrder: account.sortOrder,
          archived: account.archived,
          incomeTotal: 0,
          expenseTotal: 0,
          transfersIn: 0,
          transfersOut: 0,
          balance: account.openingBalance,
          createdAt: account.createdAt,
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
