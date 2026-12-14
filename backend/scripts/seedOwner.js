import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";
import path from "path";
import { fileURLToPath } from "url";

const backendDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
dotenv.config({ path: path.join(backendDir, ".env") });
const { OWNER_NAME, OWNER_EMAIL, OWNER_PHONE, OWNER_PASSWORD, MONGO_URI, JWT_SECRET } = process.env;
if (!OWNER_NAME || !OWNER_EMAIL || !OWNER_PHONE || !OWNER_PASSWORD || !JWT_SECRET) {
  console.error("Set OWNER_NAME, OWNER_EMAIL, OWNER_PHONE, OWNER_PASSWORD and JWT_SECRET in .env first.");
  process.exit(1);
}
await mongoose.connect(MONGO_URI || "mongodb://127.0.0.1:27017/loan_management_system");
const existing = await User.findOne({ role: "owner" });
if (existing) {
  console.log(`Owner already exists: ${existing.email}`);
} else {
  const owner = await User.create({ name: OWNER_NAME, email: OWNER_EMAIL.toLowerCase(), phone: OWNER_PHONE, passwordHash: await bcrypt.hash(OWNER_PASSWORD, 12), role: "owner" });
  console.log(`Owner created: ${owner.email}`);
}
await mongoose.disconnect();
