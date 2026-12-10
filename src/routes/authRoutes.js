const express = require("express");
const passport = require("passport");
const authController = require("../controllers/authController");
const verifyToken = require("../middleware/verifyToken");
const { authLimiter } = require("../middleware/rateLimiters");
const { isGoogleEnabled } = require("../config/passport");
const AppError = require("../utils/AppError");

const router = express.Router();

const requireGoogle = (req, res, next) =>
  isGoogleEnabled() ? next() : next(new AppError("Google login is not configured on this server", 503));

const googleAuth = (options) =>
  passport.authenticate("google", { session: false, ...options });

router.post("/signup", authLimiter, authController.signup);
router.post("/login", authLimiter, authController.login);
router.post("/logout", authController.logout);
router.get("/me", verifyToken, authController.me);

router.get("/google", requireGoogle, googleAuth({ scope: ["profile", "email"] }));
router.get(
  "/google/callback",
  requireGoogle,
  googleAuth({ failureRedirect: "/auth/google/failure" }),
  authController.googleCallback
);
router.get("/google/failure", (req, res, next) => next(new AppError("Google login failed", 401)));

module.exports = router;
