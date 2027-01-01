const { logSafeError } = require("./security/safeLogger");
const { createGracefulShutdown, registerShutdownSignals } = require("./security/gracefulShutdown");
const path = require("node:path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const helmet = require("helmet");

// Load environment variables FIRST from backend/.env regardless of cwd.
// Existing process.env values (e.g. isolated validation launcher) take precedence and are never overwritten.
dotenv.config({ path: path.resolve(__dirname, ".env") });

// Validate production configuration before importing the database pool.
if (process.env.NODE_ENV === "production") {
  require("./config/validateProductionEnv").validateProductionEnv();
}

// Import database connection AFTER environment validation
const pilot = require("./pilotAdmin/policy.cjs");
const pilotConfig = pilot.config();
const pool = require("./config/db");
const { createMongoRuntime } = require("./config/mongoRuntime");
const mongoRuntime = createMongoRuntime({ pool });

const app = express();
const PORT = process.env.PORT || 5000;
const { resolveTrustProxySetting } = require("./security/trustProxyPolicy");

app.set("trust proxy", resolveTrustProxySetting());

// ========================================
// DATABASE CONNECTION
// ========================================


// ========================================
// SECURITY AND MIDDLEWARE
// ========================================

app.use(helmet());
// All API responses (including authentication errors) are sensitive by default.
app.use("/api", require("./security/apiNoStore"));


const { isOriginAllowed } = require("./security/corsPolicy");

app.use(cors({
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }

    const corsError = new Error(
      'Origin is not allowed by NOACare CORS policy.'
    );
    corsError.status = 403;

    return callback(corsError);
  },
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
  credentials: true,
}));


app.use(express.json({ limit: "1mb" }));

// ========================================
// API ROUTES
// ========================================

// Authentication
app.use("/api/auth", require("./routes/auth"));
app.use("/api/feedback", require("./routes/feedback"));
app.use("/api/pilot/feedback", require("./routes/pilotFeedback.cjs"));
// NOACare 1.33: Application-level administrator workflows are retired (fail-closed 410).
app.use("/api/admin", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.status(410).json({
    success: false,
    code: "ADMIN_WORKFLOW_RETIRED",
    message: "Application-level administrator workflows have been removed in NOACare 1.33.",
  });
});
// Patient management
app.use("/api/patients", require("./routes/patients"));
// Global medicine search (RxNorm)
app.use("/api/drugs", require("./routes/drugSearch"));
// JWT-protected test route
const authMiddleware = require("./middleware/authMiddleware");

app.get("/api/protected", authMiddleware, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authentication successful. Protected API access granted.",
    user: {
      id: req.user.id,
      role: req.user.role,
    },
  });
});
// Patient and clinical routes will be added
// after creating their respective route files.

// ========================================
// HOMEPAGE
// ========================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    application: "NOACare",
    message: "NOACare backend is running successfully!",
    version: "1.0.0"
  });
});

// ========================================
// DATABASE HEALTH CHECK
// ========================================

// Render liveness endpoint. Database connectivity is checked before startup.
app.get("/healthz", (req, res) => {
  res.status(200).json({ status: "ok" });
});
// Readiness checks both configured connections; /healthz remains liveness.
app.get("/api/health/ready", async (req, res) => {
  try {
    await mongoRuntime.readiness();
    return res.status(200).json({ status: "ready" });
  } catch (error) {
    logSafeError("Database readiness failed:", error);
    return res.status(503).json({ status: "unavailable" });
  }
});
app.get("/api/health", authMiddleware, async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS server_time");

    res.status(200).json({
      success: true,
      application: "NOACare",
      server: "Running",
      database: "Connected",
      timestamp: result.rows[0].server_time
    });

  } catch (error) {
    logSafeError("Health check error:", error);

    res.status(503).json({
      success: false,
      server: "Running",
      database: "Disconnected"
    });
  }
});

// ========================================
// INVALID ROUTE HANDLER
// ========================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found."
  });
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((error, req, res, next) => {
  logSafeError("Backend error:", error);

  res.status(error.status || 500).json({
    success: false,
    message: error.status === 400
      ? "Invalid request data."
      : "Internal server error."
  });
});

// ========================================
// ========================================
// START SERVER
// ========================================

async function startServer() {
  try {
    await pool.query("SELECT 1");
    if (pilotConfig) {
      const owner = await pool.query("SELECT id, username, account_status FROM healthcare_professionals WHERE id=$1", [pilotConfig.ownerId]);
      if (owner.rowCount !== 1 || !pilot.isOwner(pilotConfig, owner.rows[0])) throw Error("Configured pilot owner is not an active existing account");
    }

    if (mongoRuntime.enabled) {
      app.locals.mongoDb = await mongoRuntime.connect();
      console.log("MongoDB Atlas connected (connectivity only; PostgreSQL remains primary).");
    }
    console.log("PostgreSQL Connected Successfully!");
    console.log("Database configuration: loaded");

    const listenHost = process.env.NOACARE_TEST_MODE === "true"
      ? "127.0.0.1"
      : "0.0.0.0";

    const server = app.listen(PORT, listenHost, () => {
      console.log("----------------------------------");
      console.log("NOACare Backend Started");
      console.log(`Server: http://localhost:${PORT}`);
      console.log("Database configuration: loaded");
      console.log("----------------------------------");
    });

    const shutdown = createGracefulShutdown({
      server,
      pool: mongoRuntime,
      timeoutMs: 10000,
      onLog: (message) => console.log(message),
      onError: logSafeError
    });

    registerShutdownSignals({
      shutdown,
      processObject: process
    });

    return server;
  } catch (error) {
    logSafeError("Backend startup failed:", error);

    try {
      await mongoRuntime.end();
    } catch (shutdownError) {
      logSafeError("DATABASE POOL STARTUP CLEANUP ERROR", shutdownError);
    }

    process.exit(1);
  }
}

startServer();