export function parseMonthlyExpenseInput(body) {
  const month = Number(body?.month);
  const year = Number(body?.year);
  const expensePaise = Number(body?.expensePaise);
  const { clientId } = body || {};

  if (!Number.isInteger(month) || month < 1 || month > 12
    || !Number.isInteger(year) || year < 2000 || year > 2100) {
    throw Object.assign(new Error("Valid month and year are required"), { status: 400 });
  }
  if (!Number.isSafeInteger(expensePaise) || expensePaise < 0) {
    throw Object.assign(new Error("expensePaise must be a non-negative integer"), { status: 400 });
  }
  if (typeof clientId !== "string" || !/^[A-Za-z0-9._:-]{1,80}$/.test(clientId)) {
    throw Object.assign(new Error("clientId must be a valid device identifier"), { status: 400 });
  }

  return { month, year, expensePaise, clientId };
}
