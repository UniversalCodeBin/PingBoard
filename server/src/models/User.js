import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 100, default: "" },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    tokenVersion: { type: Number, default: 0, select: false },
    statusSlug: { type: String, unique: true, sparse: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({ id: ret._id.toString(), name: ret.name ?? "", email: ret.email, createdAt: ret.createdAt }),
    },
  },
);

export default mongoose.model("User", userSchema);
