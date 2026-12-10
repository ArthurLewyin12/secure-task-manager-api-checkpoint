const jwt = require("jsonwebtoken");

const COOKIE_NAME = "jwt";

const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
};

const signToken = (userId) =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  });

function sendToken(res, user, statusCode = 200) {
  const days = Number(process.env.JWT_COOKIE_DAYS) || 1;

  res
    .cookie(COOKIE_NAME, signToken(user._id), { ...cookieOptions, maxAge: days * 24 * 60 * 60 * 1000 })
    .status(statusCode)
    .json({ status: "success", data: { user } });
}

function clearToken(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

function readToken(req) {
  const fromCookie = req.cookies?.[COOKIE_NAME];
  if (fromCookie) return fromCookie;

  const [scheme, token] = (req.headers.authorization || "").split(" ");
  return scheme === "Bearer" ? token : undefined;
}

module.exports = { sendToken, clearToken, readToken };
