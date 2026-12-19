import mongoose, { Schema, type Document, type Model } from 'mongoose';

export type AccountType = 'cash' | 'bank' | 'wallet' | 'other';

export interface IAccount extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  type: AccountType;
  openingBalance: number; // integer paisa
  color: string;
  sortOrder: number;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AccountSchema = new Schema<IAccount>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['cash', 'bank', 'wallet', 'other'], required: true, default: 'cash' },
    openingBalance: { type: Number, required: true, default: 0 },
    color: { type: String, required: true, default: '#0f766e' },
    sortOrder: { type: Number, default: 0 },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

AccountSchema.index({ userId: 1, archived: 1, sortOrder: 1 });

export const AccountModel: Model<IAccount> =
  mongoose.models.Account || mongoose.model<IAccount>('Account', AccountSchema);
