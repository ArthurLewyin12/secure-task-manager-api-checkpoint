const jwt = require("jsonwebtoken");
const { promisify } = require("util");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const catchAsync = require("../utils/catchAsync");
const { readToken } = require("../utils/authCookie");

const verifyJwt = promisify(jwt.verify);

const verifyToken = catchAsync(async (req, res, next) => {
  const token = readToken(req);
  if (!token) {
    throw new AppError("You are not logged in", 401);
  }

  const { id } = await verifyJwt(token, process.env.JWT_SECRET);

  const user = await User.findById(id);
  if (!user) {
    throw new AppError("The user of this token doesn't exist anymore", 401);
  }

  req.user = user;
  next();
});

module.exports = verifyToken;
