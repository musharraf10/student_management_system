const express = require("express");
const cors = require("cors");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");

// Route imports
const authRoutes = require("./routes/authRoutes");
const universityRoutes = require("./routes/universityRoutes");
const sectionRoutes = require("./routes/sectionRoutes");
const coachRoutes = require("./routes/coachRoutes");
const managerRoutes = require("./routes/managerRoutes");
const studentRoutes = require("./routes/studentRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const reportRoutes = require("./routes/reportRoutes");
const student360Routes = require("./routes/student360Routes");

const app = express();

// Lightweight security headers (zero extra dependencies)
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "0");
  next();
});

// Configurable CORS (comma-separated CORS_ORIGINS in production; permissive in dev)
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS policy"), false);
    },
    credentials: true,
  }),
);

// Lightweight in-memory rate limiter for auth endpoints
const authRateMap = new Map();
const authRateLimit = (req, res, next) => {
  if (process.env.NODE_ENV === "test") return next();
  const key = req.ip || "unknown";
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 40;
  const entry = authRateMap.get(key) || { count: 0, start: now };
  if (now - entry.start > windowMs) {
    entry.count = 0;
    entry.start = now;
  }
  entry.count++;
  authRateMap.set(key, entry);
  if (entry.count > maxAttempts) {
    res.status(429);
    return next(new Error("Too many authentication attempts. Please try again later."));
  }
  return next();
};

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// Health Check API
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "Student Attendance & 360° Management Portal API",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Mount Routes
app.use("/api/auth", authRateLimit, authRoutes);
app.use("/api/universities", universityRoutes);
app.use("/api/sections", sectionRoutes);
app.use("/api/coaches", coachRoutes);
app.use("/api/managers", managerRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/student360", student360Routes);

// Error Handling Middleware
app.use(notFound);
app.use(errorHandler);

module.exports = app;
