import "dotenv/config";
import mongoose from "mongoose";
import MonthlyExpense from "../src/models/MonthlyExpense.js";

const apply = process.argv.includes("--apply");
const uri = process.env.MONGODB_URI;

if (!uri) throw new Error("MONGODB_URI is required");

await mongoose.connect(uri, { autoIndex: false });

try {
  const database = mongoose.connection.db;
  const transactionCollection = database.collection("transactions");
  const budgetCollection = database.collection("budgets");
  const [transactionCount, budgetCount] = await Promise.all([
    transactionCollection.countDocuments(),
    budgetCollection.countDocuments()
  ]);
  const monthlyTotals = await transactionCollection.aggregate([
    {
      $match: {
        userId: { $exists: true },
        transactionDate: { $type: "date" },
        amount: { $type: "number" },
        type: { $in: ["expense", "refund"] }
      }
    },
    {
      $group: {
        _id: {
          userId: "$userId",
          year: { $year: "$transactionDate" },
          month: { $month: "$transactionDate" }
        },
        netExpensePaise: {
          $sum: {
            $cond: [{ $eq: ["$type", "refund"] }, { $multiply: ["$amount", -1] }, "$amount"]
          }
        }
      }
    },
    {
      $project: {
        userId: "$_id.userId",
        year: "$_id.year",
        month: "$_id.month",
        expensePaise: { $max: [0, "$netExpensePaise"] }
      }
    }
  ]).toArray();

  console.log(`Found ${transactionCount} transaction records, ${budgetCount} budgets, and ${monthlyTotals.length} user-month totals.`);
  if (!apply) {
    console.log("Dry run only. Back up MongoDB, then rerun with --apply to retain monthly expense totals and remove old transaction/budget collections.");
  } else {
    await MonthlyExpense.createIndexes();
    for (const total of monthlyTotals) {
      await MonthlyExpense.findOneAndUpdate(
        {
          userId: total.userId,
          clientId: "legacy-migration",
          year: total.year,
          month: total.month
        },
        { $set: { expensePaise: Math.round(total.expensePaise) } },
        { upsert: true, runValidators: true, setDefaultsOnInsert: true }
      );
    }
    if (transactionCount > 0) await transactionCollection.drop();
    if (budgetCount > 0) await budgetCollection.drop();
    console.log("Migration applied: only account and monthly expense summary records remain in the application database.");
  }
} finally {
  await mongoose.disconnect();
}
