import mongoose from "mongoose";

const documentGroupSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    documentIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Document",
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

documentGroupSchema.index({ userId: 1, updatedAt: -1 });

const DocumentGroup =
  mongoose.models.DocumentGroup ||
  mongoose.model("DocumentGroup", documentGroupSchema);

export default DocumentGroup;
