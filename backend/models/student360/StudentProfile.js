const mongoose = require('mongoose');
const { isSafeHttpUrl } = require('../../utils/security');

const urlField = {
  type: String,
  trim: true,
  default: '',
  validate: {
    validator: isSafeHttpUrl,
    message: 'URL must start with http:// or https://',
  },
};

const semesterRecordSchema = new mongoose.Schema(
  {
    semester: { type: String, required: true, trim: true },
    academicYear: { type: String, trim: true, default: '' },
    cgpa: { type: Number, min: 0, max: 10, default: null },
    sgpa: { type: Number, min: 0, max: 10, default: null },
    backlogs: { type: Number, min: 0, default: 0 },
    creditsEarned: { type: Number, min: 0, default: null },
    remarks: { type: String, trim: true, default: '' },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const projectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    techStack: [{ type: String, trim: true }],
    role: { type: String, trim: true, default: '' },
    projectUrl: urlField,
    repoUrl: urlField,
    status: {
      type: String,
      enum: ['planned', 'in_progress', 'completed', 'deployed'],
      default: 'completed',
    },
    completedAt: { type: Date, default: null },
    verified: { type: Boolean, default: false },
  },
  { _id: true }
);

const achievementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['academic', 'hackathon', 'certification', 'competition', 'leadership', 'sports', 'community', 'other'],
      default: 'other',
    },
    issuer: { type: String, trim: true, default: '' },
    date: { type: Date, default: Date.now },
    evidenceUrl: urlField,
    description: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const studentProfileSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      unique: true,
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
    // Extended personal / institutional info
    branch: { type: String, trim: true, uppercase: true, default: '' },
    yearOfStudy: { type: Number, min: 1, max: 6, default: null },
    profilePhotoUrl: urlField,
    dateOfBirth: { type: Date, default: null },
    gender: {
      type: String,
      enum: ['', 'male', 'female', 'non_binary', 'prefer_not_to_say'],
      default: '',
    },
    personalEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    address: { type: String, trim: true, default: '' },
    bio: { type: String, trim: true, maxlength: 1000, default: '' },
    // External links
    linkedinUrl: urlField,
    githubUrl: urlField,
    portfolioUrl: urlField,
    resumeUrl: urlField,
    // Interests
    academicInterests: [{ type: String, trim: true }],
    careerInterests: [{ type: String, trim: true }],
    // Academic background
    academics: {
      tenthPercentage: { type: Number, min: 0, max: 100, default: null },
      tenthBoard: { type: String, trim: true, default: '' },
      tenthYear: { type: Number, min: 1990, max: 2100, default: null },
      interOrDiplomaType: {
        type: String,
        enum: ['', 'intermediate', 'diploma', 'other'],
        default: '',
      },
      interOrDiplomaPercentage: { type: Number, min: 0, max: 100, default: null },
      interOrDiplomaYear: { type: Number, min: 1990, max: 2100, default: null },
      currentCgpa: { type: Number, min: 0, max: 10, default: null },
      activeBacklogs: { type: Number, min: 0, default: 0 },
      strongSubjects: [{ type: String, trim: true }],
      improvementAreas: [{ type: String, trim: true }],
      semesterRecords: [semesterRecordSchema],
    },
    // Projects & Achievements
    projects: [projectSchema],
    achievements: [achievementSchema],
    // Profile completion metadata (server-computed)
    completionPercentage: { type: Number, min: 0, max: 100, default: 0 },
    completedSections: [{ type: String }],
    incompleteSections: [{ type: String }],
    // Audit fields
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

studentProfileSchema.index({ university: 1, section: 1 });
studentProfileSchema.index({ university: 1, branch: 1, yearOfStudy: 1 });
studentProfileSchema.index({ completionPercentage: 1 });

module.exports = mongoose.model('StudentProfile', studentProfileSchema);
