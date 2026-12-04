import mongoose from "mongoose";

const tempCodeSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    code: {
      type: String,
      required: true,
      minlength: 6,
      maxlength: 6,
    },
    purpose: {
      type: String,
      enum: ["signup", "password_reset"],
      default: "signup",
      index: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    verified: {
      type: Boolean,
      default: false,
    },
    expiresAt: {
      type: Date,
      required: true,
      expires: 0,
    },
  },
  { timestamps: true },
);

tempCodeSchema.index({ email: 1, purpose: 1 });

const TempCode = mongoose.model("TempCode", tempCodeSchema);

export default TempCode;
