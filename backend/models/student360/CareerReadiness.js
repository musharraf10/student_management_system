const mongoose = require('mongoose');

const scoreField = { type: Number, min: 1, max: 5, default: null };

const careerReadinessSchema = new mongoose.Schema(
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
    // Consistent 1-5 readiness assessment scale
    englishCommunication: scoreField,
    selfIntroduction: scoreField,
    presentationSkills: scoreField,
    resumeReadiness: scoreField,
    technicalInterviewReadiness: scoreField,
    hrInterviewReadiness: scoreField,
    groupDiscussion: scoreField,
    overallReadinessScore: { type: Number, min: 0, max: 5, default: null },
    readinessTier: {
      type: String,
      enum: ['not_assessed', 'developing', 'almost_ready', 'ready'],
      default: 'not_assessed',
    },
    preferredJobRoles: [{ type: String, trim: true }],
    careerInterests: [{ type: String, trim: true }],
    placementStatus: {
      type: String,
      enum: ['preparing', 'eligible', 'shortlisted', 'interviewing', 'placed', 'higher_studies', 'not_seeking'],
      default: 'preparing',
    },
    internshipStatus: {
      type: String,
      enum: ['none', 'searching', 'ongoing', 'completed'],
      default: 'none',
    },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

careerReadinessSchema.pre('save', function () {
  const fields = [
    this.englishCommunication,
    this.selfIntroduction,
    this.presentationSkills,
    this.resumeReadiness,
    this.technicalInterviewReadiness,
    this.hrInterviewReadiness,
    this.groupDiscussion,
  ].filter((v) => typeof v === 'number' && v >= 1 && v <= 5);

  if (fields.length > 0) {
    const avg = Math.round((fields.reduce((a, b) => a + b, 0) / fields.length) * 100) / 100;
    this.overallReadinessScore = avg;
    if (avg >= 4) this.readinessTier = 'ready';
    else if (avg >= 3) this.readinessTier = 'almost_ready';
    else this.readinessTier = 'developing';
  } else {
    this.overallReadinessScore = null;
    this.readinessTier = 'not_assessed';
  }
});

careerReadinessSchema.index({ university: 1, readinessTier: 1 });
careerReadinessSchema.index({ placementStatus: 1, internshipStatus: 1 });

module.exports = mongoose.model('CareerReadiness', careerReadinessSchema);
