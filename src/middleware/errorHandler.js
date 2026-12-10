const AppError = require("../utils/AppError");

const knownErrors = {
  CastError: (err) => new AppError(`Invalid ${err.path}: ${err.value}`, 400),
  ValidationError: (err) =>
    new AppError(`Invalid data: ${Object.values(err.errors).map((e) => e.message).join(". ")}`, 400),
  JsonWebTokenError: () => new AppError("Invalid token, please log in again", 401),
  TokenExpiredError: () => new AppError("Your session has expired, please log in again", 401),
  DuplicateKey: (err) => new AppError(`This ${Object.keys(err.keyValue)[0]} is already used`, 409),
  "entity.parse.failed": () => new AppError("Invalid JSON in the body", 400),
  "entity.too.large": () => new AppError("Body too large (10kb max)", 413),
};

function toAppError(err) {
  if (err instanceof AppError) return err;

  const key = err.code === 11000 ? "DuplicateKey" : knownErrors[err.type] ? err.type : err.name;
  return knownErrors[key] ? knownErrors[key](err) : null;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const error = toAppError(err);

  if (!error) {
    console.error("Unexpected error:", err);
  }

  res.status(error ? error.statusCode : 500).json({
    status: error ? error.status : "error",
    message: error ? error.message : "Something went wrong on the server",
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
}

module.exports = errorHandler;
