const express = require("express");
const router = express.Router();
const db = require("../database/init");
const ollamaService = require("../services/ollamaService");
const memoryExtractor = require("../services/memoryExtractor");
const commandExecutor = require("../services/commandExecutor");

// Send Chat Message
router.post("/send", async (req, res) => {
  const { message } = req.body;
  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "Message content required" });
  }

  const userMessage = message.trim();
  const conversationId = String(req.body.conversationId || "default").slice(0, 100);

  db.run(
    "INSERT OR IGNORE INTO conversations (id, title) VALUES (?, ?)",
    [conversationId, String(userMessage || "New conversation").slice(0, 80)]
  );
  db.run(
    "UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    [conversationId]
  );

  // Save user message to database
  db.run(
    "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
    ["commander", "user", userMessage, conversationId]
  );

  // 1. Check for System Command Execution
  const commandResult = commandExecutor.parseAndExecute(userMessage);
  if (commandResult.executed) {
    const reply = commandResult.message;
    db.run(
      "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
      ["commander", "assistant", reply, conversationId]
    );
    return res.json({
      response: reply,
      isSystemCommand: true,
      extractedMemory: null
    });
  }

  // 2. Selective Memory Extraction
  const extractedMemory = await memoryExtractor.evaluateAndExtract(userMessage);

  // 3. Retrieve Memory Context & Recent Chat History for AI
  const memoryContext = await new Promise((resolve) => {
    db.all("SELECT key_type, content FROM memory ORDER BY pinned DESC, id DESC LIMIT 10", [], (err, rows) => {
      if (err || !rows) resolve([]);
      else resolve(rows);
    });
  });

  const chatHistory = await new Promise((resolve) => {
    db.all(
      "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY timestamp DESC, id DESC LIMIT 6",
      [conversationId],
      (err, rows) => {
        if (err || !rows) resolve([]);
        else resolve(rows.reverse());
      }
    );
  });

  // 4. Generate AI Response via Ollama or Jarvis Fallback
  let aiReply = await ollamaService.generateResponse(userMessage, chatHistory, memoryContext);

  // Append memory notification if memory was extracted
  if (extractedMemory) {
    aiReply += `\n\n🧠 *[PHANTOM Vault]* Remembered ${extractedMemory.key_type}: "${extractedMemory.content}"`;
  }

  // Save assistant message to database
  db.run(
    "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
    ["commander", "assistant", aiReply, conversationId]
  );

  return res.json({
    response: aiReply,
    isSystemCommand: false,
    extractedMemory: extractedMemory
  });
});

// Get Chat History
router.get("/history", (req, res) => {
  const conversationId = String(req.query.conversationId || "default").slice(0, 100);
  db.all(
    "SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC LIMIT 50",
    [conversationId],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json(rows);
    }
  );
});

module.exports = router;
