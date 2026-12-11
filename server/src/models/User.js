import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({ id: ret._id.toString(), email: ret.email, createdAt: ret.createdAt }),
    },
  },
);

export default mongoose.model("User", userSchema);
