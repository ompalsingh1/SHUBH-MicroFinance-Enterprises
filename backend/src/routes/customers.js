import { Router } from "express";
import multer from "multer";
import path from "path";
import crypto from "crypto";
import Customer from "../models/Customer.js";
import Loan from "../models/Loan.js";
import Payment from "../models/Payment.js";
import { protect } from "../middleware/auth.js";
import { makeInstallments } from "../utils/loan.js";
import mongoose from "mongoose";
import fs from "fs/promises";
import { uploadDir } from "../utils/paths.js";
import { supportsTransactions } from "../utils/database.js";

const router = Router();
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) =>
    cb(
      null,
      crypto.randomUUID() + path.extname(file.originalname).toLowerCase(),
    ),
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/"))
      return cb(new Error("Only image uploads are allowed"));
    cb(null, true);
  },
});
router.use(protect);
router.get("/", async (req, res) => {
  const q = String(req.query.search || "");
  const filter = {
    name: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" },
  };
  if (req.user.role === "employee") filter.employee = req.user._id;
  const customers = await Customer.find(filter)
    .populate("employee", "name")
    .populate("loan", "principal totalPayable status")
    .sort({ createdAt: -1 });
  res.json(customers);
});
router.post(
  "/",
  upload.fields([
    { name: "customerAadhaar", maxCount: 1 },
    { name: "customerPan", maxCount: 1 },
    { name: "customerPhoto", maxCount: 1 },
    { name: "customerPassbook", maxCount: 1 },
    { name: "guarantorAadhaar", maxCount: 1 },
    { name: "guarantorPan", maxCount: 1 },
    { name: "guarantorPhoto", maxCount: 1 },
    { name: "guarantorPassbook", maxCount: 1 },
  ]),
  async (req, res) => {
    let customer = null;
    let loan = null;
    let session = null;

    const removeUploadedFiles = async () => {
      const filenames = Object.values(req.files || {})
        .flat()
        .map((file) => file.filename)
        .filter(Boolean);

      await Promise.all(
        filenames.map(async (filename) => {
          try {
            await fs.unlink(path.join(uploadDir, filename));
          } catch (error) {
            if (error.code !== "ENOENT") {
              console.error("Could not remove uploaded file:", error);
            }
          }
        }),
      );
    };

    const file = (key) => req.files?.[key]?.[0]?.filename || "";
    const fail = async (status, message) => {
      await removeUploadedFiles();
      return res.status(status).json({ message });
    };

    try {
      if (req.user.role !== "employee")
        return fail(403, "Only employees can create customers");
      const b = req.body;

      const principal = Number(b.principal);
      const interest = Number(b.interest);
      const durationValue = Number(b.durationValue);
      const startDate = new Date(b.startDate);

      const allowedDurationUnits = [
        "days",
        "weeks",
        "months",
        "years",
        "custom",
      ];
      const allowedFrequencies = [
        "daily",
        "weekly",
        "monthly",
        "yearly",
        "custom",
      ];

      if (
        !Number.isFinite(principal) ||
        principal <= 0 ||
        !Number.isFinite(interest) ||
        interest < 0
      ) {
        return fail(
          400,
          "Loan amount must be positive and interest cannot be negative",
        );
      }

      if (
        !Number.isFinite(durationValue) ||
        durationValue <= 0 ||
        !Number.isInteger(durationValue)
      ) {
        return fail(400, "Duration must be a positive whole number");
      }

      if (!allowedDurationUnits.includes(b.durationUnit)) {
        return fail(400, "Invalid duration unit");
      }

      if (!allowedFrequencies.includes(b.frequency)) {
        return fail(400, "Invalid repayment frequency");
      }

      if (Number.isNaN(startDate.getTime())) {
        return fail(400, "Invalid start date");
      }

      const customDays =
        b.customDays === "" || b.customDays == null
          ? null
          : Number(b.customDays);

      if (
        (b.durationUnit === "custom" || b.frequency === "custom") &&
        (!Number.isInteger(customDays) || customDays <= 0)
      ) {
        return fail(
          400,
          "Custom duration and frequency require valid custom days",
        );
      }

      for (const key of [
        "name",
        "phone",
        "address",
        "guarantorName",
        "guarantorPhone",
        "guarantorAddress",
        "principal",
        "interest",
        "durationValue",
        "durationUnit",
        "frequency",
        "startDate",
      ]) {
        if (b[key] === undefined || b[key] === "")
          return fail(400, `${key} is required`);
      }
      const totalPayable = Math.round((principal + interest) * 100) / 100;

      const installments = makeInstallments({
        totalPayable,
        durationValue,
        durationUnit: b.durationUnit,
        frequency: b.frequency,
        customDays: customDays ?? undefined,
        startDate,
      });

      const createCustomerAndLoan = async (transactionSession) => {
        [customer] = await Customer.create([{
          name: b.name,
          phone: b.phone,
          address: b.address,
          employee: req.user._id,
          documents: {
            aadhaarPhoto: file("customerAadhaar"),
            panPhoto: file("customerPan"),
            photo: file("customerPhoto"),
            passbookPhoto: file("customerPassbook"),
          },
          guarantor: {
            name: b.guarantorName,
            phone: b.guarantorPhone,
            address: b.guarantorAddress,
            documents: {
              aadhaarPhoto: file("guarantorAadhaar"),
              panPhoto: file("guarantorPan"),
              photo: file("guarantorPhoto"),
              passbookPhoto: file("guarantorPassbook"),
            },
          },
        }], transactionSession ? { session: transactionSession } : undefined);

        [loan] = await Loan.create([{
          customer: customer._id,
          employee: req.user._id,
          principal,
          interest,
          totalPayable,
          durationValue,
          durationUnit: b.durationUnit,
          frequency: b.frequency,
          customDays,
          startDate,
          installments,
        }], transactionSession ? { session: transactionSession } : undefined);

        customer.loan = loan._id;
        await customer.save(transactionSession ? { session: transactionSession } : undefined);
      };

      if (await supportsTransactions()) {
        session = await mongoose.startSession();
        await session.withTransaction(() => createCustomerAndLoan(session));
      } else {
        try {
          await createCustomerAndLoan();
        } catch (error) {
          if (loan?._id) await Loan.deleteOne({ _id: loan._id }).catch(() => {});
          if (customer?._id) await Customer.deleteOne({ _id: customer._id }).catch(() => {});
          throw error;
        }
      }

      return res.status(201).json({ customer, loan });
    } catch (e) {
      await removeUploadedFiles();
      return res.status(400).json({ message: e.message });
    } finally {
      if (session) await session.endSession();
    }
  },
);
router.get("/:id", async (req, res) => {
  const customer = await Customer.findById(req.params.id).populate(
    "employee",
    "name phone email",
  );
  if (!customer) return res.status(404).json({ message: "Customer not found" });
  if (
    req.user.role === "employee" &&
    String(customer.employee._id) !== String(req.user._id)
  )
    return res
      .status(403)
      .json({ message: "You can only access your own customers" });
  const loans = await Loan.find({ customer: customer._id }).sort({
    createdAt: -1,
  });
  const payments = await Payment.find({ customer: customer._id })
    .populate("loan", "principal totalPayable")
    .sort({ paidAt: -1 });
  const totalReceived = payments.reduce((s, p) => s + p.amount, 0);
  res.json({
    customer,
    loans,
    payments,
    totalReceived,
    outstanding: loans.reduce(
      (s, l) =>
        s +
        Math.max(
          0,
          l.totalPayable - l.installments.reduce((a, i) => a + i.paidAmount, 0),
        ),
      0,
    ),
  });
});

router.delete("/:id", async (req, res) => {
  if (req.user.role !== "owner") {
    return res.status(403).json({
      message: "Only the owner can delete customers",
    });
  }

  let session = null;
  let documentNames = [];

  try {
    const deleteCustomerData = async (transactionSession) => {
      let customerQuery = Customer.findById(req.params.id);
      if (transactionSession) customerQuery = customerQuery.session(transactionSession);
      const customer = await customerQuery;

      if (!customer) {
        const error = new Error("Customer not found");
        error.status = 404;
        throw error;
      }

      // Collect customer and guarantor document filenames.
      const docs = [customer.documents, customer.guarantor?.documents];

      documentNames = docs.flatMap((group) =>
        group
          ? [
              group.aadhaarPhoto,
              group.panPhoto,
              group.photo,
              group.passbookPhoto,
            ].filter(Boolean)
          : [],
      );

      // Find every loan belonging to this customer.
      let loanQuery = Loan.find({ customer: customer._id }).select("_id");
      if (transactionSession) loanQuery = loanQuery.session(transactionSession);
      const loans = await loanQuery;

      const loanIds = loans.map((loan) => loan._id);

      // Collect and delete all associated payments.
      let paymentDelete = Payment.deleteMany({
        $or: [
          { customer: customer._id },
          ...(loanIds.length ? [{ loan: { $in: loanIds } }] : []),
        ],
      });
      if (transactionSession) paymentDelete = paymentDelete.session(transactionSession);
      await paymentDelete;

      // Installments are embedded in each loan, so deleting loans
      // also deletes their installments.
      let loanDelete = Loan.deleteMany({
        $or: [
          { customer: customer._id },
          ...(loanIds.length ? [{ _id: { $in: loanIds } }] : []),
        ],
      });
      if (transactionSession) loanDelete = loanDelete.session(transactionSession);
      await loanDelete;

      let customerDelete = Customer.deleteOne({
        _id: customer._id,
      });
      if (transactionSession) customerDelete = customerDelete.session(transactionSession);
      await customerDelete;
    };

    if (await supportsTransactions()) {
      session = await mongoose.startSession();
      await session.withTransaction(() => deleteCustomerData(session));
    } else {
      await deleteCustomerData();
    }

    // Database transaction succeeded. Now clean up local upload files.
    await Promise.all(
      documentNames.map(async (filename) => {
        if (
          typeof filename !== "string" ||
          !filename ||
          path.basename(filename) !== filename
        ) {
          return;
        }

        try {
          await fs.unlink(path.join(uploadDir, filename));
        } catch (error) {
          if (error.code !== "ENOENT") {
            console.error("Could not delete uploaded document:", error);
          }
        }
      }),
    );

    return res.json({
      message: "Customer, loans, installments and payment history deleted",
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      message:
        error.status === 404
          ? error.message
          : "Could not delete customer and related records",
    });
  } finally {
    if (session) await session.endSession();
  }
});

router.use((error, req, res, next) => {
  if (!error) return next();

  const filenames = Object.values(req.files || {})
    .flat()
    .map((file) => file.filename)
    .filter(Boolean);

  Promise.all(
    filenames.map((filename) =>
      fs.unlink(path.join(uploadDir, filename)).catch((cleanupError) => {
        if (cleanupError.code !== "ENOENT") {
          console.error("Could not clean uploaded document:", cleanupError);
        }
      }),
    ),
  ).finally(() => {
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ message: error.message });
    }
    return res.status(400).json({ message: error.message || "Upload failed" });
  });
});

export default router;
