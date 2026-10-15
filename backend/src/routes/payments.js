import { Router } from "express";
import Loan from "../models/Loan.js";
import Customer from "../models/Customer.js";
import Payment from "../models/Payment.js";
import { protect } from "../middleware/auth.js";
const router = Router();
router.use(protect);
router.get("/", async (req, res) => {
  const filter = req.user.role === "employee" ? { employee: req.user._id } : {};
  const payments = await Payment.find(filter).populate("customer", "name phone").populate("employee", "name").populate("loan", "principal totalPayable").sort({ paidAt: -1 });
  res.json(payments);
});
router.post("/", async (req, res) => {
  try {
    if (req.user.role !== "employee") return res.status(403).json({ message: "Only the lending employee can record payments" });
    const { loanId, installmentId, amount, paidAt } = req.body;
    const loan = await Loan.findOne({ _id: loanId, employee: req.user._id });
    if (!loan) return res.status(404).json({ message: "Loan not found for this employee" });
    const installment = loan.installments.id(installmentId);
    if (!installment) return res.status(404).json({ message: "Installment not found" });
    const amountNum = Math.round(Number(amount) * 100) / 100;
    const remaining = Math.round((installment.amount - installment.paidAmount) * 100) / 100;
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > remaining) return res.status(400).json({ message: `Enter an amount between 0.01 and ${remaining}` });
    const customer = await Customer.findById(loan.customer);
    installment.paidAmount = Math.round((installment.paidAmount + amountNum) * 100) / 100;
    installment.status = installment.paidAmount >= installment.amount ? "Paid" : "Pending";
    if (loan.installments.every(i => i.paidAmount >= i.amount)) loan.status = "Completed";
    await loan.save();
    const payment = await Payment.create({ customer: customer._id, loan: loan._id, installment: installment._id, employee: req.user._id, amount: amountNum, paidAt: paidAt || new Date(), method: "Cash" });
    res.status(201).json({ payment, installment, loanStatus: loan.status });
  } catch (e) { res.status(400).json({ message: e.message }); }
});
export default router;
