import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { updateIncomeSourceSchema } from '@/lib/validators';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { isValidObjectId } from '@/lib/utils';
import { AccountModel, IncomeSourceModel } from '@/models';
import {
  computeNextCreditDate,
  ensureIncomeCredits,
  removeSkippedMonth,
} from '@/services/income';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(req);
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return jsonError('INVALID_ID', 'Invalid income source ID.', 400);
    }

    const body = await req.json();
    const parsed = updateIncomeSourceSchema.parse(body);

    await connectDB();
    const uid = new mongoose.Types.ObjectId(session.userId);
    const sid = new mongoose.Types.ObjectId(id);

    const existing = await IncomeSourceModel.findOne({ _id: sid, userId: uid });
    if (!existing) {
      return jsonError('NOT_FOUND', 'Income source not found.', 404);
    }

    if (parsed.accountId) {
      const account = await AccountModel.findOne({
        _id: new mongoose.Types.ObjectId(parsed.accountId),
        userId: uid,
      }).lean();
      if (!account) {
        return jsonError('NOT_FOUND', 'Selected account not found.', 404);
      }
      existing.accountId = account._id;
    }

    if (parsed.name !== undefined) existing.name = parsed.name;
    if (parsed.type !== undefined) existing.type = parsed.type;
    if (parsed.amount !== undefined) existing.amount = parsed.amount;
    if (parsed.creditDay !== undefined) existing.creditDay = parsed.creditDay;
    if (parsed.startBs !== undefined) existing.startBs = parsed.startBs;
    if (parsed.endBs !== undefined) existing.endBs = parsed.endBs;
    if (parsed.isActive !== undefined) existing.isActive = parsed.isActive;
    if (parsed.notes !== undefined) existing.notes = parsed.notes;

    await existing.save();

    if (parsed.restoreSkippedMonth) {
      await removeSkippedMonth(session.userId, id, parsed.restoreSkippedMonth);
      await ensureIncomeCredits(session.userId);
    }

    const updated = await IncomeSourceModel.findOne({ _id: sid, userId: uid }).lean();
    if (!updated) {
      return jsonError('NOT_FOUND', 'Income source not found.', 404);
    }

    return jsonOk({
      incomeSource: {
        _id: String(updated._id),
        name: updated.name,
        type: updated.type,
        amount: updated.amount,
        creditDay: updated.creditDay,
        accountId: String(updated.accountId),
        startBs: updated.startBs,
        endBs: updated.endBs,
        isActive: updated.isActive,
        skippedMonths: updated.skippedMonths ?? [],
        notes: updated.notes,
        nextCreditDate: computeNextCreditDate(updated),
      },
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
      return jsonError('INVALID_ID', 'Invalid income source ID.', 400);
    }

    await connectDB();
    const res = await IncomeSourceModel.deleteOne({
      _id: new mongoose.Types.ObjectId(id),
      userId: new mongoose.Types.ObjectId(session.userId),
    });

    if (res.deletedCount === 0) {
      return jsonError('NOT_FOUND', 'Income source not found.', 404);
    }

    // Past transactions remain in history as-is
    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
