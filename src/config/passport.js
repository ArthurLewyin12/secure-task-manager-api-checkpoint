const passport = require("passport");
const { Strategy: GoogleStrategy } = require("passport-google-oauth20");
const User = require("../models/User");

const isGoogleEnabled = () =>
  Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

async function findOrCreateGoogleUser(profile) {
  const email = profile.emails?.[0]?.value;

  const conditions = [{ googleId: profile.id }];
  if (email) conditions.push({ email });

  const existing = await User.findOne({ $or: conditions });
  if (existing) {
    if (!existing.googleId) {
      existing.googleId = profile.id;
      await existing.save();
    }
    return existing;
  }

  return User.create({ name: profile.displayName || "Google user", email, googleId: profile.id });
}

function setupPassport() {
  if (!isGoogleEnabled()) {
    console.log("Google login is off: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set");
    return;
  }

  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || "http://localhost:3000/auth/google/callback",
      },
      (accessToken, refreshToken, profile, done) => {
        findOrCreateGoogleUser(profile)
          .then((user) => done(null, user))
          .catch(done);
      }
    )
  );
}

module.exports = { setupPassport, isGoogleEnabled };
