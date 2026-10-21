import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";
const router = Router();

router.post("/login", async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password)
      return res
        .status(400)
        .json({ message: "Email/phone and password are required" });
    const user = await User.findOne({
      $or: [
        { email: String(identifier).toLowerCase() },
        { phone: String(identifier) },
      ],
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({
        message: "Invalid email/phone or password",
      });
    }

    if (!user.active) {
      return res.status(403).json({
        message: "Your account has been deactivated. Please contact the owner.",
      });
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "12h" },
    );
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        photo: user.photo,
      },
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});
router.get("/me", protect, (req, res) => res.json({ user: req.user }));
export default router;
