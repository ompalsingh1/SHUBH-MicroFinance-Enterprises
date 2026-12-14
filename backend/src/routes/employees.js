import { Router } from "express";
import bcrypt from "bcryptjs";
import multer from "multer";
import path from "path";
import crypto from "crypto";
import User from "../models/User.js";
import Customer from "../models/Customer.js";
import Loan from "../models/Loan.js";
import { protect, ownerOnly } from "../middleware/auth.js";
import { uploadDir } from "../utils/paths.js";
import fs from "fs/promises";
const router = Router();
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, cb) => {
  if (!file.mimetype.startsWith("image/")) return cb(new Error("Only image uploads are allowed"));
  cb(null, true);
}});
router.use(protect, ownerOnly);
router.get("/", async (req, res) => {
  const q = String(req.query.search || "");
  const employees = await User.find({ role: "employee", name: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } }).select("-passwordHash").sort({ createdAt: -1 });
  const ids = employees.map(e => e._id);
  const [customerCounts, loanCounts] = await Promise.all([
    Customer.aggregate([
      { $match: { employee: { $in: ids } } },
      { $group: { _id: "$employee", count: { $sum: 1 } } },
    ]),
    Loan.aggregate([
      { $match: { employee: { $in: ids } } },
      { $group: { _id: "$employee", count: { $sum: 1 } } },
    ]),
  ]);
  const customerCountByEmployee = new Map(customerCounts.map(x => [String(x._id), x.count]));
  const loanCountByEmployee = new Map(loanCounts.map(x => [String(x._id), x.count]));
  const result = employees.map(e => ({
    ...e.toObject(),
    customerCount: customerCountByEmployee.get(String(e._id)) || 0,
    loanCount: loanCountByEmployee.get(String(e._id)) || 0,
  }));
  res.json(result);
});
router.post("/", upload.single("photo"), async (req, res) => {
  try {
    const { name, phone, email, password } = req.body;
    const removeUploadedPhoto = async () => {
      if (req.file?.filename) {
        try {
          await fs.unlink(path.join(uploadDir, req.file.filename));
        } catch (error) {
          if (error.code !== "ENOENT") console.error("Could not remove uploaded employee photo:", error);
        }
      }
    };
    if (!name || !phone || !email || !password) {
      await removeUploadedPhoto();
      return res.status(400).json({ message: "Name, phone, email and password are required" });
    }
    const exists = await User.findOne({ $or: [{ email: email.toLowerCase() }, { phone }] });
    if (exists) {
      await removeUploadedPhoto();
      return res.status(409).json({ message: "Email or phone already exists" });
    }
    const employee = await User.create({
      name, phone, email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12),
      photo: req.file ? req.file.filename : "", role: "employee"
    });
    res.status(201).json({ id: employee._id, name: employee.name, phone: employee.phone, email: employee.email, photo: employee.photo, role: employee.role });
  } catch (e) {
    if (req.file?.filename) {
      try {
        await fs.unlink(path.join(uploadDir, req.file.filename));
      } catch (error) {
        if (error.code !== "ENOENT") console.error("Could not remove uploaded employee photo:", error);
      }
    }
    res.status(400).json({ message: e.message });
  }
});
router.get("/:id", async (req, res) => {
  const employee = await User.findOne({ _id: req.params.id, role: "employee" }).select("-passwordHash");
  if (!employee) return res.status(404).json({ message: "Employee not found" });
  const customers = await Customer.find({ employee: employee._id }).populate("loan").sort({ createdAt: -1 });
  const loans = await Loan.find({ employee: employee._id }).populate("customer", "name phone").sort({ createdAt: -1 });
  res.json({ employee, customers, loans });
});

router.patch("/:id/status", async (req, res) => {
  try {
    const { active } = req.body;

    if (typeof active !== "boolean") {
      return res.status(400).json({
        message: "Active status must be true or false",
      });
    }

    const employee = await User.findOneAndUpdate(
      {
        _id: req.params.id,
        role: "employee",
      },
      { $set: { active } },
      {
        new: true,
        runValidators: true,
      },
    ).select("-passwordHash");

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found",
      });
    }

    return res.json({
      message: active
        ? "Employee access has been activated"
        : "Employee access has been deactivated",
      employee,
    });
  } catch (error) {
    return res.status(400).json({
      message: "Could not update employee status",
    });
  }
});

router.use((error, req, res, next) => {
  if (!error) return next();

  const removePhoto = async () => {
    if (!req.file?.filename) return;
    try {
      await fs.unlink(path.join(uploadDir, req.file.filename));
    } catch (cleanupError) {
      if (cleanupError.code !== "ENOENT") {
        console.error("Could not clean uploaded employee photo:", cleanupError);
      }
    }
  };

  removePhoto().finally(() => {
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ message: error.message });
    }
    return res.status(400).json({ message: error.message || "Upload failed" });
  });
});

export default router;
