const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Please provide an email'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/,
        'Please provide a valid email address',
      ],
    },
    password: {
      type: String,
      required: [true, 'Please provide a password'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: ['super_admin', 'manager', 'coach'],
      default: 'coach',
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'archived'],
      default: 'active',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    archivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    managedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedUniversities: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'University',
      },
    ],
    assignedSections: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Section',
      },
    ],
    permissions: {
      addStudents: {
        type: Boolean,
        default: false,
      },
      editStudents: {
        type: Boolean,
        default: false,
      },
      deleteStudents: {
        type: Boolean,
        default: false,
      },
      editAttendance: {
        type: Boolean,
        default: false,
      },
      exportReports: {
        type: Boolean,
        default: false,
      },
      // Student 360° module permissions (additive, safe defaults)
      viewStudent360: {
        type: Boolean,
        default: false,
      },
      editStudent360Profile: {
        type: Boolean,
        default: false,
      },
      addStudent360Observations: {
        type: Boolean,
        default: false,
      },
      viewBehavioralConcerns: {
        type: Boolean,
        default: false,
      },
      manageAssessments: {
        type: Boolean,
        default: false,
      },
      manageShortlists: {
        type: Boolean,
        default: false,
      },
      exportStudent360Reports: {
        type: Boolean,
        default: false,
      },
    },
    // Manager-specific capability flags (Super Admin controls; defaults false)
    managerPermissions: {
      manageCoaches: {
        type: Boolean,
        default: false,
      },
      assignCoachSections: {
        type: Boolean,
        default: false,
      },
      manageStudents: {
        type: Boolean,
        default: false,
      },
      viewRankings: {
        type: Boolean,
        default: false,
      },
      exportReports: {
        type: Boolean,
        default: false,
      },
      viewBehavioralConcerns: {
        type: Boolean,
        default: false,
      },
      manageAssessments: {
        type: Boolean,
        default: false,
      },
      manageShortlists: {
        type: Boolean,
        default: false,
      },
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ role: 1, status: 1 });
userSchema.index({ assignedUniversities: 1 });
userSchema.index({ assignedSections: 1 });

// Hash password before saving
userSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return;
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare entered password with hashed password in database
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', userSchema);

module.exports = User;
