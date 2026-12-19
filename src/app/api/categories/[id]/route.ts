import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { updateCategorySchema } from '@/lib/validators';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { isValidObjectId } from '@/lib/utils';
import { BudgetModel, CategoryModel, TransactionModel } from '@/models';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(req);
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return jsonError('INVALID_ID', 'Invalid category ID.', 400);
    }

    const body = await req.json();
    const parsed = updateCategorySchema.parse(body);

    await connectDB();
    const category = await CategoryModel.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(id),
        userId: new mongoose.Types.ObjectId(session.userId),
      },
      { $set: parsed },
      { new: true }
    ).lean();

    if (!category) {
      return jsonError('NOT_FOUND', 'Category not found.', 404);
    }

    return jsonOk({
      category: {
        _id: String(category._id),
        name: category.name,
        nameNe: category.nameNe ?? '',
        type: category.type,
        color: category.color,
        icon: category.icon,
        sortOrder: category.sortOrder,
        archived: category.archived,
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
      return jsonError('INVALID_ID', 'Invalid category ID.', 400);
    }

    const reassignTo = req.nextUrl.searchParams.get('reassignTo');
    await connectDB();
    const uid = new mongoose.Types.ObjectId(session.userId);
    const cid = new mongoose.Types.ObjectId(id);

    const category = await CategoryModel.findOne({ _id: cid, userId: uid }).lean();
    if (!category) {
      return jsonError('NOT_FOUND', 'Category not found.', 404);
    }

    const txCount = await TransactionModel.countDocuments({ userId: uid, categoryId: cid });
    if (txCount > 0) {
      if (!reassignTo) {
        return jsonError(
          'CATEGORY_HAS_TRANSACTIONS',
          'This category has transactions. Pass ?reassignTo=<categoryId> or archive it instead.',
          409,
          { txCount }
        );
      }
      if (!isValidObjectId(reassignTo) || reassignTo === id) {
        return jsonError('INVALID_REASSIGN', 'Please select a valid different category.', 400);
      }
      const target = await CategoryModel.findOne({
        _id: new mongoose.Types.ObjectId(reassignTo),
        userId: uid,
      }).lean();
      if (!target) {
        return jsonError('NOT_FOUND', 'Target category not found.', 404);
      }
      await TransactionModel.updateMany(
        { userId: uid, categoryId: cid },
        { $set: { categoryId: target._id } }
      );
    }

    await Promise.all([
      BudgetModel.deleteMany({ userId: uid, categoryId: cid }),
      CategoryModel.deleteOne({ _id: cid, userId: uid }),
    ]);

    return jsonOk({ ok: true, reassignedCount: txCount });
  } catch (err) {
    return handleApiError(err);
  }
}
