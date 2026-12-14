import mongoose from "mongoose";
const installmentSchema = new mongoose.Schema({
  number: Number,
  dueDate: Date,
  amount: Number,
  paidAmount: { type: Number, default: 0 },
  status: { type: String, enum: ["Pending", "Paid", "Overdue"], default: "Pending" }
}, { _id: true });
const loanSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  principal: { type: Number, required: true, min: 0.01 },
  interest: { type: Number, required: true, min: 0 },
  totalPayable: { type: Number, required: true },
  durationValue: { type: Number, required: true, min: 1 },
  durationUnit: { type: String, enum: ["days", "weeks", "months", "years", "custom"], required: true },
  frequency: { type: String, enum: ["daily", "weekly", "monthly", "yearly", "custom"], required: true },
  customDays: { type: Number, default: null },
  startDate: { type: Date, required: true },
  installments: [installmentSchema],
  status: { type: String, enum: ["Active", "Completed"], default: "Active" }
}, { timestamps: true });
loanSchema.index({ employee: 1, createdAt: -1 });
loanSchema.index({ customer: 1, createdAt: -1 });
export default mongoose.model("Loan", loanSchema);
