import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface DayOverrideSubdoc {
  day: number;
  amount: number; // integer paisa
}

export interface IBudget extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  bs: {
    y: number;
    m: number;
  };
  monthlyLimit: number | null; // integer paisa
  dailyLimit: number | null; // integer paisa
  dayOverrides: DayOverrideSubdoc[];
  repeatMonthly: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DayOverrideSchema = new Schema<DayOverrideSubdoc>(
  {
    day: { type: Number, required: true, min: 1, max: 32 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const BudgetSchema = new Schema<IBudget>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    bs: {
      y: { type: Number, required: true },
      m: { type: Number, required: true, min: 1, max: 12 },
    },
    monthlyLimit: { type: Number, default: null },
    dailyLimit: { type: Number, default: null },
    dayOverrides: { type: [DayOverrideSchema], default: [] },
    repeatMonthly: { type: Boolean, default: true },
  },
  { timestamps: true }
);

BudgetSchema.index(
  { userId: 1, categoryId: 1, 'bs.y': 1, 'bs.m': 1 },
  { unique: true, name: 'unique_budget_per_category_month' }
);

export const BudgetModel: Model<IBudget> =
  mongoose.models.Budget || mongoose.model<IBudget>('Budget', BudgetSchema);
