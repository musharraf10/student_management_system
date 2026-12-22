/**
 * Idempotent backfill script: populates Student360Snapshot documents
 * for all existing active/inactive Student records without modifying
 * any Student, AttendanceDay, or AttendanceRecord documents.
 *
 * Usage: node scripts/backfillStudent360Snapshots.js
 */
const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/database');
const Student = require('../models/Student');
const { refreshStudentSnapshot } = require('../services/student360/snapshotService');

async function backfill() {
  await connectDB();
  console.log('Starting Student 360° snapshot backfill...');

  const cursor = Student.find({}).select('_id name rollNumber').cursor();
  let processed = 0;
  let failed = 0;

  for await (const student of cursor) {
    try {
      await refreshStudentSnapshot(student._id);
      processed++;
      if (processed % 100 === 0) {
        console.log(`Processed ${processed} student snapshots...`);
      }
    } catch (err) {
      failed++;
      console.error(`Failed snapshot for ${student.rollNumber} (${student._id}):`, err.message);
    }
  }

  console.log(`Backfill complete: ${processed} succeeded, ${failed} failed.`);
  await mongoose.disconnect();
}

backfill().catch((err) => {
  console.error('Backfill fatal error:', err);
  process.exit(1);
});
