import mongoose from "mongoose";

export const PROJECT_NAME_MAX = 100;
export const PROJECT_DESCRIPTION_MAX = 500;

const projectSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: PROJECT_NAME_MAX },
    description: { type: String, trim: true, maxlength: PROJECT_DESCRIPTION_MAX, default: "" },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        name: ret.name,
        description: ret.description,
        createdAt: ret.createdAt,
        updatedAt: ret.updatedAt,
      }),
    },
  },
);

projectSchema.index({ owner: 1, createdAt: -1, _id: -1 });
projectSchema.index({ owner: 1, name: 1 }, { unique: true });

export default mongoose.model("Project", projectSchema);
