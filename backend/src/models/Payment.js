import mongoose from "mongoose";
const paymentSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true },
  loan: { type: mongoose.Schema.Types.ObjectId, ref: "Loan", required: true },
  installment: { type: mongoose.Schema.Types.ObjectId, required: true },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  amount: { type: Number, required: true, min: 0.01 },
  paidAt: { type: Date, default: Date.now },
  method: { type: String, default: "Cash", immutable: true }
}, { timestamps: true });
export default mongoose.model("Payment", paymentSchema);
