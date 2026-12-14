import { Router } from "express";
import { protect } from "../middleware/auth.js";
import Customer from "../models/Customer.js";
import Loan from "../models/Loan.js";
import Payment from "../models/Payment.js";
import User from "../models/User.js";

const router = Router();
router.use(protect);

router.get("/", async (req, res) => {
  const employeeFilter = req.user.role === "employee" ? { employee: req.user._id } : {};
  const paymentFilter = req.user.role === "employee" ? { employee: req.user._id } : {};
  const [employees, customers, loans, collected, recentPayments, overdueLoans] = await Promise.all([
    req.user.role === "owner" ? User.countDocuments({ role: "employee" }) : Promise.resolve(0),
    Customer.countDocuments(employeeFilter),
    Loan.countDocuments(employeeFilter),
    Payment.aggregate([
      { $match: paymentFilter },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    Payment.find(paymentFilter)
      .populate("customer", "name phone")
      .populate("employee", "name")
      .populate("loan", "principal totalPayable")
      .sort({ paidAt: -1 })
      .limit(6),
    Loan.find(employeeFilter)
      .populate("customer", "name phone")
      .populate("employee", "name")
      .sort({ startDate: 1 }),
  ]);

  const now = new Date();
  const overdue = overdueLoans.flatMap((loan) =>
    loan.installments
      .filter((installment) =>
        installment.paidAmount < installment.amount &&
        new Date(installment.dueDate) < now
      )
      .map((installment) => ({
        id: String(installment._id),
        customerId: String(loan.customer?._id || ""),
        customerName: loan.customer?.name || "Unknown customer",
        customerPhone: loan.customer?.phone || "",
        employeeName: loan.employee?.name || "",
        loanId: String(loan._id),
        installmentNumber: installment.number,
        dueDate: installment.dueDate,
        amount: installment.amount,
        paidAmount: installment.paidAmount,
        remaining: Math.max(0, installment.amount - installment.paidAmount),
      })),
  ).sort((a, b) => new Date(b.dueDate) - new Date(a.dueDate));

  res.json({
    summary: {
      employees,
      customers,
      loans,
      collected: collected[0]?.total || 0,
    },
    recentPayments,
    overdue,
  });
});

export default router;
