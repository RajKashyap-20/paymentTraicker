import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { auth } from "../middleware/auth.js";

const router = Router();

function tokenFor(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });
}

router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80
      || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || typeof password !== "string" || password.length < 8 || password.length > 128) {
      return res.status(400).json({ message: "Name and a valid email/password are required" });
    }
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) return res.status(409).json({ message: "Email is already registered" });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name: name.trim(), email: email.toLowerCase().trim(), passwordHash });
    res.status(201).json({ token: tokenFor(user), user: { id: user.id, name: user.name, email: user.email, currency: user.currency } });
  } catch (error) { next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    res.json({ token: tokenFor(user), user: { id: user.id, name: user.name, email: user.email, currency: user.currency } });
  } catch (error) { next(error); }
});

router.post("/logout", auth, (req, res) => res.status(204).end());
router.get("/me", auth, (req, res) => {
  res.json({ id: req.user.id, name: req.user.name, email: req.user.email, currency: req.user.currency });
});
router.patch("/me", auth, async (req, res, next) => {
  try {
    if (req.body.name) req.user.name = req.body.name.trim();
    if (req.body.currency === "INR") req.user.currency = "INR";
    await req.user.save();
    res.json({ id: req.user.id, name: req.user.name, email: req.user.email, currency: req.user.currency });
  } catch (error) { next(error); }
});

export default router;
