import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { SUGGESTED_CATEGORIES } from '@/lib/icons';
import { CategoryModel } from '@/models';

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    await connectDB();
    const uid = new mongoose.Types.ObjectId(session.userId);

    const existing = await CategoryModel.find({ userId: uid }).select('name sortOrder').lean();
    const existingNames = new Set(existing.map((c) => c.name.toLowerCase()));
    let nextOrder = existing.reduce((max, c) => Math.max(max, c.sortOrder), -1) + 1;

    const toCreate = SUGGESTED_CATEGORIES.filter(
      (s) => !existingNames.has(s.name.toLowerCase())
    ).map((s) => ({
      userId: uid,
      name: s.name,
      nameNe: s.nameNe,
      type: 'expense' as const,
      color: s.color,
      icon: s.icon,
      sortOrder: nextOrder++,
      archived: false,
    }));

    if (toCreate.length > 0) {
      await CategoryModel.insertMany(toCreate);
    }

    const categories = await CategoryModel.find({ userId: uid, archived: false })
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();

    return jsonOk(
      {
        addedCount: toCreate.length,
        categories: categories.map((c) => ({
          _id: String(c._id),
          name: c.name,
          nameNe: c.nameNe ?? '',
          type: c.type,
          color: c.color,
          icon: c.icon,
          sortOrder: c.sortOrder,
          archived: c.archived,
        })),
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
