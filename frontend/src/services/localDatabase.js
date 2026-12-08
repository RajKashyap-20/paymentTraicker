import api from "./api";
import { summarizeTransactions, summarizeYear } from "../utils/finance";

const DATABASE_NAME = "spendsense-local";
const DATABASE_VERSION = 1;
let databasePromise;

function openDatabase() {
  if (!("indexedDB" in window)) {
    return Promise.reject(new Error("This browser does not support local transaction storage."));
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("transactions")) {
          const transactions = database.createObjectStore("transactions", { keyPath: "id", autoIncrement: true });
          transactions.createIndex("byUser", "userId");
        }
        if (!database.objectStoreNames.contains("budgets")) {
          const budgets = database.createObjectStore("budgets", { keyPath: "id" });
          budgets.createIndex("byUser", "userId");
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Unable to open local transaction storage."));
      request.onblocked = () => reject(new Error("Close other SpendSense tabs to upgrade local storage."));
    });
  }
  return databasePromise;
}

function runStore(storeName, mode, operation) {
  return openDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    let result;
    try {
      operation(store, (value) => { result = value; });
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error || new Error("Local storage operation failed."));
    transaction.onabort = () => reject(transaction.error || new Error("Local storage operation was cancelled."));
  }));
}

export function getClientId() {
  const key = "spendsense_client_id";
  let clientId = localStorage.getItem(key);
  if (!clientId) {
    clientId = crypto.randomUUID();
    localStorage.setItem(key, clientId);
  }
  return clientId;
}

export async function getTransactions(userId) {
  return runStore("transactions", "readonly", (store, setResult) => {
    const request = store.index("byUser").getAll(String(userId));
    request.onsuccess = () => setResult(request.result.sort((a, b) =>
      String(b.transactionDate).localeCompare(String(a.transactionDate)) || b.id - a.id
    ));
  });
}

export async function saveTransaction(userId, item) {
  const transactions = await getTransactions(userId);
  if (item.externalTransactionId && transactions.some((tx) => tx.externalTransactionId === item.externalTransactionId && tx.id !== item.id)) {
    throw new Error("This imported transaction is already saved on this browser.");
  }
  const current = item.id ? transactions.find((tx) => tx.id === item.id) : null;
  if (item.id && !current) throw new Error("Transaction not found for this account.");
  const now = new Date().toISOString();
  const record = {
    ...current,
    ...item,
    userId: String(userId),
    transactionDate: String(item.transactionDate).slice(0, 10),
    source: item.source || current?.source || "manual",
    createdAt: current?.createdAt || now,
    updatedAt: now
  };
  return runStore("transactions", "readwrite", (store, setResult) => {
    const request = record.id ? store.put(record) : store.add(record);
    request.onsuccess = () => setResult(request.result);
  });
}

export async function deleteTransaction(userId, id) {
  const current = (await getTransactions(userId)).find((transaction) => transaction.id === Number(id));
  if (!current) throw new Error("Transaction not found for this account.");
  return runStore("transactions", "readwrite", (store, setResult) => {
    const request = store.delete(current.id);
    request.onsuccess = () => setResult(true);
  });
}

export async function getMonthlyTransactions(userId, month, year) {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  return (await getTransactions(userId)).filter((transaction) =>
    String(transaction.transactionDate).startsWith(prefix)
  );
}

export async function getMonthlySummary(userId, month, year) {
  const transactions = await getMonthlyTransactions(userId, month, year);
  return { month, year, ...summarizeTransactions(transactions), transactions };
}

export async function getYearlySummary(userId, year) {
  return summarizeYear(await getTransactions(userId), Number(year));
}

function budgetId(userId, month, year) {
  return `${userId}:${year}:${month}`;
}

export async function getBudget(userId, month, year) {
  return runStore("budgets", "readonly", (store, setResult) => {
    const request = store.get(budgetId(userId, month, year));
    request.onsuccess = () => setResult(request.result || null);
  });
}

export async function saveBudget(userId, month, year, totalLimit) {
  const record = { id: budgetId(userId, month, year), userId: String(userId), month, year, totalLimit };
  return runStore("budgets", "readwrite", (store, setResult) => {
    const request = store.put(record);
    request.onsuccess = () => setResult(record);
  });
}

export async function deleteBudget(userId, month, year) {
  return runStore("budgets", "readwrite", (store, setResult) => {
    const request = store.delete(budgetId(userId, month, year));
    request.onsuccess = () => setResult(true);
  });
}

export async function syncMonthlyExpense(userId, month, year) {
  const summary = await getMonthlySummary(userId, month, year);
  return api.post("/summaries/monthly-expense", {
    clientId: getClientId(),
    month,
    year,
    expensePaise: summary.expense
  });
}
