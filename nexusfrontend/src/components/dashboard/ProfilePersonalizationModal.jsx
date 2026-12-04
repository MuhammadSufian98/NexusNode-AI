"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  ArrowRight,
  ChevronLeft,
  Check,
  CheckCircle2,
  Loader2,
  Briefcase,
  GraduationCap,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "@/store/authStore";
import {
  PERSONALIZATION_ROLES,
  PERSONALIZATION_FIELDS,
  PERSONALIZATION_QUALIFICATIONS,
} from "@/lib/personalizationOptions";

export default function ProfilePersonalizationModal({ isOpen, onClose }) {
  const { user, savePersonalization } = useAuth();

  const existingRole = user?.personalization?.role || "";
  const existingField = user?.personalization?.field || "";
  const existingQual = user?.personalization?.qualification || "";

  const isCustomRole =
    existingRole && !PERSONALIZATION_ROLES.includes(existingRole);
  const isCustomField =
    existingField && !PERSONALIZATION_FIELDS.includes(existingField);

  const [step, setStep] = useState(1); // 1: Role & Field, 2: Qualification, 3: Saving/Confirming
  const [role, setRole] = useState(isCustomRole ? "Other" : existingRole);
  const [customRole, setCustomRole] = useState(isCustomRole ? existingRole : "");
  const [field, setField] = useState(isCustomField ? "Other" : existingField);
  const [customField, setCustomField] = useState(
    isCustomField ? existingField : ""
  );
  const [qualification, setQualification] = useState(existingQual);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (!role || !field || !qualification || isSaving) return;
    setIsSaving(true);
    setStep(3);
    try {
      await savePersonalization({
        role,
        customRole,
        field,
        customField,
        qualification,
      });
      toast.success("AI personalization updated!");
      setTimeout(() => {
        setIsSaving(false);
        setStep(1);
        onClose?.();
      }, 1100);
    } catch (err) {
      setIsSaving(false);
      setStep(2);
      toast.error(err?.userFriendlyMessage || err?.message || "Failed to save personalization");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Personalize your AI answers"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border-subtle flex items-center justify-between bg-surface-elevated/50">
          <div className="flex items-center gap-2">
            {step === 2 ? (
              <GraduationCap size={16} className="text-accent" />
            ) : (
              <Briefcase size={16} className="text-accent" />
            )}
            <span className="text-sm font-bold text-text-primary">
              Personalize Your AI Answers
            </span>
          </div>
          {step !== 3 && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div className="p-5">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="modal-step-1"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.16 }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Role
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PERSONALIZATION_ROLES.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setRole(item)}
                        className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                          role === item
                            ? "bg-accent-soft border-accent text-accent"
                            : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary"
                        } ${item === "Other" ? "col-span-2" : ""}`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  {role === "Other" && (
                    <input
                      type="text"
                      value={customRole}
                      onChange={(e) => setCustomRole(e.target.value)}
                      placeholder="Enter your role..."
                      className="w-full mt-1.5 bg-surface-elevated border border-border-subtle focus:border-accent rounded-xl px-3 py-2 text-xs text-text-primary placeholder:text-text-muted outline-none"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Field of Focus
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PERSONALIZATION_FIELDS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setField(item)}
                        className={`px-3 py-1.5 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                          field === item
                            ? "bg-accent text-accent-fg border-accent"
                            : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  {field === "Other" && (
                    <input
                      type="text"
                      value={customField}
                      onChange={(e) => setCustomField(e.target.value)}
                      placeholder="Enter your field..."
                      className="w-full mt-1.5 bg-surface-elevated border border-border-subtle focus:border-accent rounded-xl px-3 py-2 text-xs text-text-primary placeholder:text-text-muted outline-none"
                    />
                  )}
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={!role || !field}
                    onClick={() => setStep(2)}
                    className="px-4 py-2 rounded-xl bg-accent text-accent-fg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer hover:opacity-95 active:scale-[0.98] transition-all"
                  >
                    <span>Next</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="modal-step-2"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.16 }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Qualification Level
                  </label>
                  <div className="space-y-1.5">
                    {PERSONALIZATION_QUALIFICATIONS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setQualification(item)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                          qualification === item
                            ? "bg-accent-soft border-accent text-accent"
                            : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        <span>{item}</span>
                        {qualification === item && (
                          <Check size={14} className="text-accent" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-elevated flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft size={14} />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    disabled={!qualification || isSaving}
                    onClick={handleSave}
                    className="px-4 py-2 rounded-xl bg-accent text-accent-fg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer hover:opacity-95 active:scale-[0.98] transition-all"
                  >
                    <CheckCircle2 size={14} />
                    <span>Save & Personalize</span>
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="modal-step-3"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-8 flex flex-col items-center text-center space-y-3"
              >
                <div className="w-11 h-11 rounded-2xl bg-accent-soft border border-accent/25 text-accent flex items-center justify-center">
                  <Loader2 size={20} className="animate-spin" />
                </div>
                <p className="text-sm font-bold text-text-primary">
                  Personalizing your RAG model...
                </p>
                <p className="text-xs text-text-muted">
                  Calibrating explanations for {qualification || "your profile"}.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
