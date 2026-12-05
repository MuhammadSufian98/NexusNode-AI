import mongoose from "mongoose";

const studyArtifactSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["student", "teacher", "researcher"],
      required: true,
    },
    mode: {
      type: String,
      required: true,
    },
    scopeKey: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
    },
    difficulty: {
      type: String,
      default: "mixed",
    },
    topic: {
      type: String,
      default: null,
    },
    documentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Document",
      },
    ],
    documentCount: {
      type: Number,
      default: 0,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  { timestamps: true },
);

studyArtifactSchema.index({ userId: 1, scopeKey: 1 });
studyArtifactSchema.index({ userId: 1, updatedAt: -1 });

const StudyArtifact =
  mongoose.models.StudyArtifact ||
  mongoose.model("StudyArtifact", studyArtifactSchema);

export default StudyArtifact;
