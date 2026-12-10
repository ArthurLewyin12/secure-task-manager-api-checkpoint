require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");

const REQUIRED_ENV = ["MONGO_URI", "JWT_SECRET"];
const missing = REQUIRED_ENV.filter((name) => !process.env[name]);

if (missing.length) {
  console.error(`Missing in .env: ${missing.join(", ")} (see .env.example)`);
  process.exit(1);
}

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception, shutting down:", err);
  process.exit(1);
});

const app = require("./src/app");
const PORT = process.env.PORT || 3000;

async function start() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");

  const server = app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });

  process.on("unhandledRejection", (err) => {
    console.error("Unhandled rejection, shutting down:", err);
    server.close(() => process.exit(1));
  });
}

start().catch((err) => {
  console.error("Could not start the server:", err.message);
  process.exit(1);
});
