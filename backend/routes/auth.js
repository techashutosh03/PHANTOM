const express = require("express");
const router = express.Router();
const userConfig = require("../config/userConfig.json");
const db = require("../database/init");
const {
  safeEqual,
  makeToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth
} = require("../middleware/sessionAuth");

// Login Endpoint
router.post("/login", (req, res) => {
  const { username, password } = req.body;
  const expectedUsername = process.env.PHANTOM_USERNAME || "commander";
  const expectedPassword = process.env.PHANTOM_PASSWORD;

  if (!expectedPassword) {
    return res.status(503).json({ error: "Server login password is not configured" });
  }

  if (
    !safeEqual(username, expectedUsername) ||
    !safeEqual(password, expectedPassword)
  ) {
    return res.status(401).json({ error: "Invalid username or password" });
  }

  setSessionCookie(res, makeToken(username));

  // Log login activity
  db.run("INSERT INTO activity_logs (action, details) VALUES (?, ?)", [
    "LOGIN",
    `Commander ${userConfig.name} logged into PHANTOM OS`
  ]);

  return res.json({
    success: true,
    username,
    user: {
      username: expectedUsername,
      name: userConfig.name,
      role: userConfig.role
    },
    redirect: "/pages/boot.html"
  });
});

// Logout Endpoint
router.post("/logout", (req, res) => {
  clearSessionCookie(res);
  res.json({ success: true });
});

// User profile Endpoint
router.get("/profile", requireAuth, (req, res) => {
  // Fetch skills and interests from memory table
  db.all("SELECT * FROM memory WHERE key_type IN ('skill', 'interest', 'goal', 'roadmap')", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    const skills = rows.filter(r => r.key_type === 'skill').map(r => r.content).join(", ");
    const interests = rows.filter(r => r.key_type === 'interest').map(r => r.content).join(", ");
    const goalRow = rows.find(r => r.key_type === 'goal');
    const roadmapRow = rows.find(r => r.key_type === 'roadmap');

    res.json({
      username: userConfig.username,
      name: userConfig.name,
      role: userConfig.role,
      skills: skills || "Java, Node.js, Python, HTML, CSS, JavaScript",
      interests: interests || "Autonomous AI Agents, Sci-Fi UI, Neural Architectures, Robotics",
      currentGoal: goalRow ? goalRow.content : "Become a World-Class AI Systems Engineer",
      nextMilestone: "Learn PyTorch & Deep Learning Fundamentals",
      roadmap: roadmapRow ? roadmapRow.content : "Master Ollama -> Build PHANTOM OS -> Deploy Autonomous Agents",
      progress: 42
    });
  });
});

module.exports = router;
