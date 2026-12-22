const mongoose = require('mongoose');
const { isSafeHttpUrl } = require('../../utils/security');

const SKILL_CATEGORIES = [
  'Programming Languages',
  'Frontend Development',
  'Backend Development',
  'Database',
  'DSA',
  'CS Fundamentals',
  'AI/ML',
  'Data Science',
  'Cloud and DevOps',
  'Tools and Technologies',
];

const studentSkillSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    university: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      required: true,
    },
    section: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      required: true,
    },
    skillName: {
      type: String,
      required: [true, 'Skill name is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: SKILL_CATEGORIES,
      required: [true, 'Skill category is required'],
    },
    proficiency: {
      type: Number,
      required: [true, 'Proficiency level (1-5) is required'],
      min: 1,
      max: 5,
    },
    evidence: {
      type: String,
      trim: true,
      default: '',
    },
    referenceUrl: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: isSafeHttpUrl,
        message: 'Reference URL must start with http:// or https://',
      },
    },
    isLatest: {
      type: Boolean,
      default: true,
    },
    assessedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assessmentDate: {
      type: Date,
      default: Date.now,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

// Allows historical skill assessments over time while indexing latest efficiently
studentSkillSchema.index({ student: 1, skillName: 1, isLatest: 1 });
studentSkillSchema.index({ university: 1, category: 1, skillName: 1, proficiency: -1 });
studentSkillSchema.index({ section: 1, isLatest: 1 });

const StudentSkill = mongoose.model('StudentSkill', studentSkillSchema);
StudentSkill.SKILL_CATEGORIES = SKILL_CATEGORIES;

module.exports = StudentSkill;
