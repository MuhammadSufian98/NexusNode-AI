import mongoose from "mongoose";
import DocumentGroup from "./documentGroups.model.js";
import Document from "./documents.model.js";
import User from "../auth/auth.model.js";

/**
 * Validate and resolve an array of documentIds owned by the user.
 */
async function validateOwnedDocumentIds(rawDocumentIds, userId) {
  if (!Array.isArray(rawDocumentIds)) {
    return { error: "documentIds must be an array of document IDs.", status: 400 };
  }

  const uniqueIds = Array.from(
    new Set(rawDocumentIds.map((id) => String(id || "").trim()).filter(Boolean))
  );

  for (const id of uniqueIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return { error: `Invalid documentId: ${id}`, status: 400 };
    }
  }

  const objectIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id));
  if (objectIds.length > 0) {
    const ownedDocs = await Document.find({
      _id: { $in: objectIds },
      userId,
    })
      .select("_id")
      .lean();

    if (ownedDocs.length !== objectIds.length) {
      return { error: "One or more documents were not found.", status: 404 };
    }
  }

  return { objectIds };
}

export const listDocumentGroups = async (req, res) => {
  try {
    const groups = await DocumentGroup.find({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .populate("documentIds", "fileName name status pages totalChunks embeddedChunks")
      .lean();

    return res.status(200).json({ success: true, groups });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to list document groups.",
    });
  }
};

export const createDocumentGroup = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select("planTier limits features")
      .lean();

    if (!user?.features?.allowMultiPdfGroups) {
      return res.status(403).json({
        success: false,
        message: "Multi-PDF document groups are not enabled for your plan.",
      });
    }

    if (user.planTier !== "unlimited") {
      const existingGroupsCount = await DocumentGroup.countDocuments({
        userId: req.user._id,
      });
      const maxGroups = Number(user.limits?.maxDocumentGroups || 0);
      if (existingGroupsCount >= maxGroups) {
        return res.status(403).json({
          success: false,
          message: `Document group limit (${maxGroups}) reached for your plan.`,
        });
      }
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Group name is required.",
      });
    }

    const rawDocumentIds = req.body?.documentIds ?? [];
    const { objectIds, error, status } = await validateOwnedDocumentIds(
      rawDocumentIds,
      req.user._id
    );
    if (error) {
      return res.status(status).json({ success: false, message: error });
    }

    const group = await DocumentGroup.create({
      userId: req.user._id,
      name: name.slice(0, 120),
      documentIds: objectIds,
    });

    const populated = await DocumentGroup.findById(group._id)
      .populate("documentIds", "fileName name status pages totalChunks embeddedChunks")
      .lean();

    return res.status(201).json({ success: true, group: populated || group });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create document group.",
    });
  }
};

export const updateDocumentGroup = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("features").lean();
    if (!user?.features?.allowMultiPdfGroups) {
      return res.status(403).json({
        success: false,
        message: "Multi-PDF document groups are not enabled for your plan.",
      });
    }

    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document group ID.",
      });
    }

    const group = await DocumentGroup.findOne({ _id: id, userId: req.user._id });
    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Document group not found.",
      });
    }

    if (req.body?.name !== undefined) {
      const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
      if (!name) {
        return res.status(400).json({
          success: false,
          message: "Group name cannot be empty.",
        });
      }
      group.name = name.slice(0, 120);
    }

    if (req.body?.documentIds !== undefined) {
      const { objectIds, error, status } = await validateOwnedDocumentIds(
        req.body.documentIds,
        req.user._id
      );
      if (error) {
        return res.status(status).json({ success: false, message: error });
      }
      group.documentIds = objectIds;
    }

    await group.save();

    const populated = await DocumentGroup.findById(group._id)
      .populate("documentIds", "fileName name status pages totalChunks embeddedChunks")
      .lean();

    return res.status(200).json({ success: true, group: populated || group });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update document group.",
    });
  }
};

export const deleteDocumentGroup = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document group ID.",
      });
    }

    const deleted = await DocumentGroup.findOneAndDelete({
      _id: id,
      userId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Document group not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Document group deleted.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to delete document group.",
    });
  }
};
