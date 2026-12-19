import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { updateAccountSchema } from '@/lib/validators';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { isValidObjectId } from '@/lib/utils';
import { AccountModel, IncomeSourceModel, TransactionModel } from '@/models';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(req);
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return jsonError('INVALID_ID', 'Invalid account ID.', 400);
    }

    const body = await req.json();
    const parsed = updateAccountSchema.parse(body);

    await connectDB();
    const account = await AccountModel.findOneAndUpdate(
      { _id: new mongoose.Types.ObjectId(id), userId: new mongoose.Types.ObjectId(session.userId) },
      { $set: parsed },
      { new: true }
    ).lean();

    if (!account) {
      return jsonError('NOT_FOUND', 'Account not found.', 404);
    }

    return jsonOk({
      account: { ...account, _id: String(account._id), userId: String(account.userId) },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(req);
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return jsonError('INVALID_ID', 'Invalid account ID.', 400);
    }

    await connectDB();
    const uid = new mongoose.Types.ObjectId(session.userId);
    const aid = new mongoose.Types.ObjectId(id);

    const account = await AccountModel.findOne({ _id: aid, userId: uid }).lean();
    if (!account) {
      return jsonError('NOT_FOUND', 'Account not found.', 404);
    }

    const [txCount, sourceCount] = await Promise.all([
      TransactionModel.countDocuments({
        userId: uid,
        $or: [{ accountId: aid }, { toAccountId: aid }],
      }),
      IncomeSourceModel.countDocuments({ userId: uid, accountId: aid }),
    ]);

    if (txCount > 0 || sourceCount > 0) {
      return jsonError(
        'ACCOUNT_IN_USE',
        'This account has transactions or income sources. Please archive it instead.',
        409,
        { txCount, sourceCount }
      );
    }

    await AccountModel.deleteOne({ _id: aid, userId: uid });
    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
