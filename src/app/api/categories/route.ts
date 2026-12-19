import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { createCategorySchema } from '@/lib/validators';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { CategoryModel } from '@/models';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';
    await connectDB();

    const filter: Record<string, unknown> = {
      userId: new mongoose.Types.ObjectId(session.userId),
    };
    if (!includeArchived) filter.archived = false;

    const categories = await CategoryModel.find(filter)
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();

    return jsonOk({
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
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const body = await req.json();
    const parsed = createCategorySchema.parse(body);

    await connectDB();
    const uid = new mongoose.Types.ObjectId(session.userId);
    const last = await CategoryModel.findOne({ userId: uid })
      .sort({ sortOrder: -1 })
      .select('sortOrder')
      .lean();

    const category = await CategoryModel.create({
      userId: uid,
      name: parsed.name,
      nameNe: parsed.nameNe ?? '',
      type: 'expense',
      color: parsed.color,
      icon: parsed.icon,
      sortOrder: parsed.sortOrder ?? (last ? last.sortOrder + 1 : 0),
      archived: parsed.archived ?? false,
    });

    return jsonOk(
      {
        category: {
          _id: String(category._id),
          name: category.name,
          nameNe: category.nameNe,
          type: category.type,
          color: category.color,
          icon: category.icon,
          sortOrder: category.sortOrder,
          archived: category.archived,
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
