import mongoose from "mongoose";

const monthlyExpenseSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  clientId: { type: String, required: true, trim: true, maxlength: 80 },
  month: { type: Number, required: true, min: 1, max: 12 },
  year: { type: Number, required: true, min: 2000, max: 2100 },
  expensePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger }
}, { timestamps: true });

monthlyExpenseSchema.index(
  { userId: 1, clientId: 1, year: 1, month: 1 },
  { unique: true, name: "user_client_monthly_expense_unique" }
);
monthlyExpenseSchema.index({ userId: 1, year: 1, month: 1 });

export default mongoose.model("MonthlyExpense", monthlyExpenseSchema);
