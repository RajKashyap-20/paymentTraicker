export function notFound(req, res) {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found` });
}

export function errorHandler(err, req, res, next) {
  const status = err.status || (err.name === "ValidationError" ? 400 : 500);
  if (err.code === 11000) {
    return res.status(409).json({ message: "Duplicate record" });
  }
  console.error(JSON.stringify({ message: err.message, path: req.originalUrl, method: req.method }));
  res.status(status).json({ message: status === 500 ? "Internal server error" : err.message });
}
