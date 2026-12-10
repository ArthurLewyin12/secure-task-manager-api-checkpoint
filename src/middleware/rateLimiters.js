const { rateLimit } = require("express-rate-limit");

const FIFTEEN_MINUTES = 15 * 60 * 1000;

const limiter = (limit, message) =>
  rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { status: "fail", message },
  });

const authLimiter = limiter(
  Number(process.env.AUTH_RATE_LIMIT) || 5,
  "Too many tries, please try again in 15 minutes"
);

const apiLimiter = limiter(
  Number(process.env.API_RATE_LIMIT) || 100,
  "Too many requests, please try again later"
);

module.exports = { authLimiter, apiLimiter };
