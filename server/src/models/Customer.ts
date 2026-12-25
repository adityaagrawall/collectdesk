import { Schema, model, Types } from "mongoose";

export interface CustomerDoc {
  _id: Types.ObjectId;
  name: string;
  phone: string;
  area: string;
  creditLimit: number;
  createdAt: Date;
  updatedAt: Date;
}

const customerSchema = new Schema<CustomerDoc>(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    area: { type: String, required: true, trim: true },
    creditLimit: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

customerSchema.index({ name: "text", phone: "text" });

export const Customer = model<CustomerDoc>("Customer", customerSchema);
