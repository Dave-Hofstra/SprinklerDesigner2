const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const PORT = 3002;
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'sprinkler_designs.sqlite');

// Ensure data directory exists
const fs = require('fs');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// ============== Database Setup ==============
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

// Create tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS designs (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`);

function loadDesign(id) {
  const row = db.prepare('SELECT data FROM designs WHERE id = ?').get(id);
  return row ? JSON.parse(row.data) : null;
}

function saveDesign(id, data) {
  const json = JSON.stringify(data);
  const now = new Date().toISOString();
  db.prepare(
    'INSERT OR REPLACE INTO designs (id, data, updated_at) VALUES (?, ?, ?)'
  ).run(id, json, now);
}

function listDesigns() {
  return db.prepare('SELECT id, updated_at FROM designs ORDER BY updated_at DESC').all();
}

// ============== Express Setup ==============
app.use(express.json({ limit: '10mb' }));

// Mount the API at /SprinklerDesigner2/api
const router = express.Router();

// SSE clients list and pending broadcast queue
const sseClients = [];
let broadcastTimer = null;
let pendingDesignUpdates = new Map();  // designId -> data
let pendingDesignList = false;

function broadcastMessage(msg) {
  const payload = JSON.stringify(msg);
  sseClients.forEach(res => {
    res.write(`data: ${payload}\n\n`);
  });
}

function debouncedBroadcast() {
  if (broadcastTimer) clearTimeout(broadcastTimer);
  broadcastTimer = setTimeout(() => {
    // Send all pending design updates
    for (const [designId, data] of pendingDesignUpdates) {
      broadcastMessage({ type: 'designUpdate', designId, data });
    }
    pendingDesignUpdates.clear();

    // Send updated design list
    if (pendingDesignList) {
      const designs = listDesigns();
      broadcastMessage({ type: 'designList', designs });
      pendingDesignList = false;
    }
    broadcastTimer = null;
  }, 200);  // 200ms debounce to batch rapid updates
}

function queueDesignUpdate(designId, data) {
  pendingDesignUpdates.set(designId, data);
  pendingDesignList = true;
  debouncedBroadcast();
}

function queueDesignList() {
  pendingDesignList = true;
  debouncedBroadcast();
}

// SSE stream for real-time updates
router.get('/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });

  // Send current design list
  const designs = listDesigns();
  res.write(`data: ${JSON.stringify({ type: 'designList', designs })}\n\n`);

  sseClients.push(res);

  req.on('close', () => {
    const idx = sseClients.indexOf(res);
    if (idx !== -1) sseClients.splice(idx, 1);
  });
});

// Get all designs (list only)
router.get('/designs', (req, res) => {
  res.json(listDesigns());
});

// Get a specific design
router.get('/designs/:id', (req, res) => {
  const data = loadDesign(req.params.id);
  if (!data) return res.status(404).json({ error: 'Design not found' });
  res.json(data);
});

// Save/update a design
router.put('/designs/:id', (req, res) => {
  const { id } = req.params;
  const data = req.body;
  if (!data || !data.sprinklers) {
    return res.status(400).json({ error: 'Invalid design data' });
  }
  saveDesign(id, data);
  // Broadcast this update + refreshed list to all connected clients
  queueDesignUpdate(id, data);
  queueDesignList();
  res.json({ success: true });
});

// Delete a design
router.delete('/designs/:id', (req, res) => {
  db.prepare('DELETE FROM designs WHERE id = ?').run(req.params.id);
  queueDesignList();
  res.json({ success: true });
});

// Mount the router
app.use('/SprinklerDesigner2/api', router);

// Also handle direct access for local testing
app.use('/api', router);

app.listen(PORT, () => {
  console.log(`Sprinkler Designer 2 server running on port ${PORT}`);
});