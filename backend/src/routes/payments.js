import { Router } from "express";
import Loan from "../models/Loan.js";
import Customer from "../models/Customer.js";
import Payment from "../models/Payment.js";
import { protect } from "../middleware/auth.js";
import { supportsTransactions } from "../utils/database.js";
import mongoose from "mongoose";
const router = Router();
router.use(protect);
router.get("/", async (req, res) => {
  const filter = req.user.role === "employee" ? { employee: req.user._id } : {};
  const payments = await Payment.find(filter).populate("customer", "name phone").populate("employee", "name").populate("loan", "principal totalPayable").sort({ paidAt: -1 });
  res.json(payments);
});
router.post("/", async (req, res) => {
  let session = null;
  try {
    const { loanId, installmentId, amount, paidAt } = req.body;
    if (!["owner", "employee"].includes(req.user.role)) {
      return res.status(403).json({ message: "Only an owner or employee can record payments" });
    }

    const loanFilter =
      req.user.role === "employee"
        ? { _id: loanId, employee: req.user._id }
        : { _id: loanId };
    const loan = await Loan.findOne(loanFilter);
    if (!loan) return res.status(404).json({ message: "Loan not found" });
    const installment = loan.installments.id(installmentId);
    if (!installment) return res.status(404).json({ message: "Installment not found" });
    const amountNum = Math.round(Number(amount) * 100) / 100;
    const remaining = Math.round((installment.amount - installment.paidAmount) * 100) / 100;
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > remaining) return res.status(400).json({ message: `Enter an amount between 0.01 and ${remaining}` });
    const paymentDate = paidAt ? new Date(paidAt) : new Date();
    if (Number.isNaN(paymentDate.getTime())) return res.status(400).json({ message: "Invalid payment date" });
    const customer = await Customer.findById(loan.customer);
    if (!customer) return res.status(404).json({ message: "Customer not found" });

    const updateInstallment = () => {
      installment.paidAmount = Math.round((installment.paidAmount + amountNum) * 100) / 100;
      installment.status =
        installment.paidAmount >= installment.amount
          ? "Paid"
          : new Date(installment.dueDate) < new Date()
            ? "Overdue"
            : "Pending";
      if (loan.installments.every(i => i.paidAmount >= i.amount)) loan.status = "Completed";
    };

    if (await supportsTransactions()) {
      session = await mongoose.startSession();
      let payment;
      await session.withTransaction(async () => {
        updateInstallment();
        await loan.save({ session });
        [payment] = await Payment.create([{
          customer: customer._id,
          loan: loan._id,
          installment: installment._id,
          employee: loan.employee,
          amount: amountNum,
          paidAt: paymentDate,
          method: "Cash",
        }], { session });
      });
      return res.status(201).json({ payment, installment, loanStatus: loan.status });
    }

    const previousPaidAmount = installment.paidAmount;
    const previousStatus = installment.status;
    const previousLoanStatus = loan.status;
    updateInstallment();

    try {
      await loan.save();
    } catch (error) {
      installment.paidAmount = previousPaidAmount;
      installment.status = previousStatus;
      loan.status = previousLoanStatus;
      throw error;
    }

    try {
      const payment = await Payment.create({
        customer: customer._id,
        loan: loan._id,
        installment: installment._id,
        employee: loan.employee,
        amount: amountNum,
        paidAt: paymentDate,
        method: "Cash",
      });
      return res.status(201).json({ payment, installment, loanStatus: loan.status });
    } catch (error) {
      installment.paidAmount = previousPaidAmount;
      installment.status = previousStatus;
      loan.status = previousLoanStatus;
      await loan.save().catch((rollbackError) => {
        console.error("Could not roll back loan after payment failure:", rollbackError);
      });
      throw error;
    }
  } catch (e) { return res.status(400).json({ message: e.message }); }
  finally {
    if (session) await session.endSession();
  }
});
export default router;
