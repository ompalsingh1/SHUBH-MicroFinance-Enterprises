import mongoose from "mongoose";

export async function supportsTransactions() {
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    return Boolean(hello.setName);
  } catch {
    return false;
  }
}
