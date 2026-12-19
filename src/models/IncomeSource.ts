import mongoose, { Schema, type Document, type Model } from 'mongoose';

export type IncomeSourceType = 'salary' | 'business' | 'freelance' | 'rent' | 'other';

export interface BsYearMonthSubdoc {
  y: number;
  m: number;
}

export interface IIncomeSource extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  type: IncomeSourceType;
  amount: number; // integer paisa
  creditDay: number; // 1..32 (32 = last day of BS month)
  accountId: mongoose.Types.ObjectId;
  startBs: BsYearMonthSubdoc;
  endBs: BsYearMonthSubdoc | null;
  isActive: boolean;
  skippedMonths: BsYearMonthSubdoc[];
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const BsYearMonthSchema = new Schema<BsYearMonthSubdoc>(
  {
    y: { type: Number, required: true },
    m: { type: Number, required: true, min: 1, max: 12 },
  },
  { _id: false }
);

const IncomeSourceSchema = new Schema<IIncomeSource>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['salary', 'business', 'freelance', 'rent', 'other'],
      default: 'salary',
      required: true,
    },
    amount: { type: Number, required: true, min: 1 },
    creditDay: { type: Number, required: true, min: 1, max: 32 },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    startBs: { type: BsYearMonthSchema, required: true },
    endBs: { type: BsYearMonthSchema, default: null },
    isActive: { type: Boolean, default: true },
    skippedMonths: { type: [BsYearMonthSchema], default: [] },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

IncomeSourceSchema.index({ userId: 1, isActive: 1 });

export const IncomeSourceModel: Model<IIncomeSource> =
  mongoose.models.IncomeSource ||
  mongoose.model<IIncomeSource>('IncomeSource', IncomeSourceSchema);
