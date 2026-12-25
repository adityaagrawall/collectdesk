import { Schema, model, Types } from "mongoose";

export interface FollowupDoc {
  _id: Types.ObjectId;
  customerId: Types.ObjectId;
  note: string;
  promisedDate: Date;
  promisedAmount?: number;
  createdAt: Date;
}

const followupSchema = new Schema<FollowupDoc>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    note: { type: String, required: true, trim: true },
    promisedDate: { type: Date, required: true },
    promisedAmount: { type: Number, min: 1 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Followup = model<FollowupDoc>("Followup", followupSchema);
