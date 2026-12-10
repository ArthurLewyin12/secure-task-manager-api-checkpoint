const User = require("../models/User");
const AppError = require("../utils/AppError");
const catchAsync = require("../utils/catchAsync");
const { sendToken, clearToken } = require("../utils/authCookie");

exports.signup = catchAsync(async (req, res) => {
  const { name, email, password } = req.body;

  if (!password) {
    throw new AppError("password is required", 400);
  }

  const user = await User.create({ name, email, password });
  sendToken(res, user, 201);
});

exports.login = catchAsync(async (req, res) => {
  const { email, password } = req.body;

  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    throw new AppError("email and password are required", 400);
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select("+password");

  // same message for both cases, so nobody can find which emails have an account
  if (!user || !(await user.correctPassword(password))) {
    throw new AppError("Incorrect email or password", 401);
  }

  sendToken(res, user);
});

exports.logout = (req, res) => {
  clearToken(res);
  res.status(200).json({ status: "success", message: "Logged out" });
};

exports.me = (req, res) => {
  res.status(200).json({ status: "success", data: { user: req.user } });
};

exports.googleCallback = (req, res) => {
  sendToken(res, req.user);
};
