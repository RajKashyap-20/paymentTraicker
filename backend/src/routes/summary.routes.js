import { Router } from "express";
import MonthlyExpense from "../models/MonthlyExpense.js";
import { auth } from "../middleware/auth.js";
import { parseMonthlyExpenseInput } from "../utils/monthlyExpenseInput.js";

const router = Router();
router.use(auth);

router.post("/monthly-expense", async (req, res, next) => {
  try {
    const { month, year, expensePaise, clientId } = parseMonthlyExpenseInput(req.body);

    await MonthlyExpense.findOneAndUpdate(
      { userId: req.user.id, clientId, year, month },
      { $set: { expensePaise } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    const [summary] = await MonthlyExpense.aggregate([
      { $match: { userId: req.user._id, year, month } },
      { $group: { _id: null, expensePaise: { $sum: "$expensePaise" } } }
    ]);
    res.json({ month, year, expensePaise: summary?.expensePaise || 0 });
  } catch (error) { next(error); }
});

router.get("/monthly", async (req, res, next) => {
  try {
    const month = Number(req.query.month);
    const year = Number(req.query.year);
    if (!Number.isInteger(month) || month < 1 || month > 12
      || !Number.isInteger(year) || year < 2000 || year > 2100) {
      return res.status(400).json({ message: "Valid month and year are required" });
    }
    const [summary] = await MonthlyExpense.aggregate([
      { $match: { userId: req.user._id, year, month } },
      { $group: { _id: null, expensePaise: { $sum: "$expensePaise" } } }
    ]);
    res.json({ month, year, expensePaise: summary?.expensePaise || 0 });
  } catch (error) { next(error); }
});

router.get("/yearly", async (req, res, next) => {
  try {
    const year = Number(req.query.year);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return res.status(400).json({ message: "Valid year is required" });
    }
    const results = await MonthlyExpense.aggregate([
      { $match: { userId: req.user._id, year } },
      { $group: { _id: "$month", expensePaise: { $sum: "$expensePaise" } } },
      { $sort: { _id: 1 } }
    ]);
    const byMonth = Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      expensePaise: 0
    }));
    results.forEach((row) => { byMonth[row._id - 1].expensePaise = row.expensePaise; });
    res.json({ year, months: byMonth, annualExpensePaise: byMonth.reduce((sum, item) => sum + item.expensePaise, 0) });
  } catch (error) { next(error); }
});

export default router;
