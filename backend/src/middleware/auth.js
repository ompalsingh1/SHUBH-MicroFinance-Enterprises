import jwt from "jsonwebtoken";
import User from "../models/User.js";
export async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: "Please log in" });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-passwordHash");
    if (!user || !user.active) return res.status(401).json({ message: "Account unavailable" });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired session" });
  }
}
export const ownerOnly = (req, res, next) => {
  if (req.user?.role !== "owner") return res.status(403).json({ message: "Owner access required" });
  next();
};
export const employeeOnly = (req, res, next) => {
  if (req.user?.role !== "employee") return res.status(403).json({ message: "Employee access required" });
  next();
};
