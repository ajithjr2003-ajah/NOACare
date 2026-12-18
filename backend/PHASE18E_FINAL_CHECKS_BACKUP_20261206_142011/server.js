const { logSafeError } = require("./security/safeLogger");
const { createGracefulShutdown } = require("./security/gracefulShutdown");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const helmet = require("helmet");

// Load environment variables FIRST
dotenv.config();

// Import database connection AFTER dotenv
const pool = require("./config/db");

const app = express();
const PORT = process.env.PORT || 5000;

// ========================================
// DATABASE CONNECTION
// ========================================


// ========================================
// SECURITY AND MIDDLEWARE
// ========================================

app.use(helmet());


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
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false,
}));


app.use(express.json({ limit: "1mb" }));

// ========================================
// API ROUTES
// ========================================

// Authentication
app.use("/api/auth", require("./routes/auth"));
// Administrator-only professional account verification
app.use("/api/admin", require("./routes/adminAccounts"));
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

    console.log("PostgreSQL Connected Successfully!");
    console.log(`Database: ${process.env.DB_NAME}`);

    const listenHost = process.env.NOACARE_TEST_MODE === "true"
      ? "127.0.0.1"
      : "0.0.0.0";

    const server = app.listen(PORT, listenHost, () => {
      console.log("----------------------------------");
      console.log("NOACare Backend Started");
      console.log(`Server: http://localhost:${PORT}`);
      console.log(`Database: ${process.env.DB_NAME}`);
      console.log("----------------------------------");
    });

    const shutdown = createGracefulShutdown({
      server,
      pool,
      timeoutMs: 10000,
      onLog: (message) => console.log(message),
      onError: logSafeError
    });

    process.on("SIGINT", () => {
      void shutdown("SIGINT");
    });

    process.on("SIGTERM", () => {
      void shutdown("SIGTERM");
    });

    return server;
  } catch (error) {
    logSafeError("Backend startup failed:", error);

    try {
      await pool.end();
    } catch (shutdownError) {
      logSafeError("DATABASE POOL STARTUP CLEANUP ERROR", shutdownError);
    }

    process.exit(1);
  }
}

startServer();