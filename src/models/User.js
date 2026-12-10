const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const validator = require("validator");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "name is required"],
      trim: true,
      maxlength: [50, "name can't be longer than 50 characters"],
    },
    email: {
      type: String,
      required: [true, "email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      validate: [validator.isEmail, "email is not valid"],
    },
    password: {
      type: String,
      minlength: [8, "password must have at least 8 characters"],
      select: false,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({ id: ret._id, name: ret.name, email: ret.email }),
    },
  }
);

userSchema.pre("save", async function () {
  if (this.isModified("password") && this.password) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

userSchema.methods.correctPassword = async function (candidate) {
  return Boolean(this.password) && bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model("User", userSchema);
