const mongoose = require('mongoose');

const DEFAULT_WEIGHTS = {
  technicalSkills: 25,
  academicPerformance: 20,
  assessments: 20,
  careerReadiness: 15,
  projectsAndAchievements: 10,
  learningProgress: 10,
};

const WEIGHT_KEYS = Object.keys(DEFAULT_WEIGHTS);

const rankingConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
    },
    weights: {
      technicalSkills: { type: Number, min: 0, max: 100, default: DEFAULT_WEIGHTS.technicalSkills },
      academicPerformance: { type: Number, min: 0, max: 100, default: DEFAULT_WEIGHTS.academicPerformance },
      assessments: { type: Number, min: 0, max: 100, default: DEFAULT_WEIGHTS.assessments },
      careerReadiness: { type: Number, min: 0, max: 100, default: DEFAULT_WEIGHTS.careerReadiness },
      projectsAndAchievements: { type: Number, min: 0, max: 100, default: DEFAULT_WEIGHTS.projectsAndAchievements },
      learningProgress: { type: Number, min: 0, max: 100, default: DEFAULT_WEIGHTS.learningProgress },
    },
    minCoveragePercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 50,
    },
    minAssessedCategories: {
      type: Number,
      min: 1,
      max: 6,
      default: 3,
    },
    recencyWindowDays: {
      type: Number,
      min: 30,
      max: 730,
      default: 180,
    },
    excludeBehavioralConcerns: {
      type: Boolean,
      default: true,
    },
    version: {
      type: Number,
      default: 1,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

const validateWeightsTotal = (weights = {}) => {
  let total = 0;
  for (const key of WEIGHT_KEYS) {
    const val = Number(weights[key]);
    if (Number.isNaN(val) || val < 0 || val > 100) {
      return { valid: false, total: NaN, error: `Weight for '${key}' must be a number between 0 and 100` };
    }
    total += val;
  }
  const rounded = Math.round(total * 100) / 100;
  if (Math.abs(rounded - 100) > 0.01) {
    return { valid: false, total: rounded, error: `Weights must total 100% (currently ${rounded}%)` };
  }
  return { valid: true, total: rounded, error: null };
};

rankingConfigSchema.pre('validate', function () {
  const result = validateWeightsTotal(this.weights || {});
  if (!result.valid) {
    this.invalidate('weights', result.error);
  }
});

const RankingConfig = mongoose.model('RankingConfig', rankingConfigSchema);
RankingConfig.DEFAULT_WEIGHTS = DEFAULT_WEIGHTS;
RankingConfig.WEIGHT_KEYS = WEIGHT_KEYS;
RankingConfig.validateWeightsTotal = validateWeightsTotal;

module.exports = RankingConfig;
