import mongoose from "mongoose";
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  photo: { type: String, default: "" },
  role: { type: String, enum: ["owner", "employee"], required: true, default: "employee" },
  active: { type: Boolean, default: true }
}, { timestamps: true });
export default mongoose.model("User", userSchema);
