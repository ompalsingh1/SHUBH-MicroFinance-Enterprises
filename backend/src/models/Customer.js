import mongoose from "mongoose";
const personDocs = {
  aadhaarPhoto: { type: String, default: "" },
  panPhoto: { type: String, default: "" },
  photo: { type: String, default: "" },
  passbookPhoto: { type: String, default: "" }
};
const customerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  address: { type: String, required: true, trim: true },
  documents: { type: personDocs, default: () => ({}) },
  guarantor: {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    documents: { type: personDocs, default: () => ({}) }
  },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  loan: { type: mongoose.Schema.Types.ObjectId, ref: "Loan" }
}, { timestamps: true });
customerSchema.index({ employee: 1, createdAt: -1 });
customerSchema.index({ createdAt: -1 });
export default mongoose.model("Customer", customerSchema);
