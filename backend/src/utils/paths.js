import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const backendDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

export const uploadDir = path.join(backendDir, "uploads");

export function ensureUploadDir() {
  fs.mkdirSync(uploadDir, { recursive: true });
}
