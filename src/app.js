const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const mongoSanitize = require("express-mongo-sanitize");
const xss = require("xss-clean");
const passport = require("passport");

const authRoutes = require("./routes/authRoutes");
const taskRoutes = require("./routes/taskRoutes");
const { apiLimiter } = require("./middleware/rateLimiters");
const errorHandler = require("./middleware/errorHandler");
const AppError = require("./utils/AppError");
const { setupPassport } = require("./config/passport");

const app = express();

app.use(helmet());
app.use(apiLimiter);
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use(xss());

setupPassport();
app.use(passport.initialize());

app.get("/", (req, res) => {
  res.json({ status: "success", message: "Secure Task Manager API" });
});

app.use("/auth", authRoutes);
app.use("/tasks", taskRoutes);

app.all("*", (req, res, next) => {
  next(new AppError(`Can't find ${req.method} ${req.originalUrl} on this server`, 404));
});

app.use(errorHandler);

module.exports = app;
