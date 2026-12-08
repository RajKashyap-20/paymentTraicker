export const rupees = (paise) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format((paise || 0) / 100);
export const toPaise = (rupeesValue) => Math.round(Number(rupeesValue) * 100);
