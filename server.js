const express = require('express');
const Database = require('better-sqlite3');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

// Multer config for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, name);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i;
    if (allowed.test(path.extname(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// SQLite database
const dbPath = path.join(__dirname, 'data', 'layercraft.db');
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    canvas_width INTEGER DEFAULT 800,
    canvas_height INTEGER DEFAULT 600,
    data TEXT NOT NULL,
    thumbnail TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// --- API Routes ---

// Upload image
app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  res.json({
    filename: req.file.filename,
    url: `/uploads/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size
  });
});

// Save project
app.post('/api/projects', (req, res) => {
  const { name, canvasWidth, canvasHeight, data, thumbnail } = req.body;
  if (!name || !data) {
    return res.status(400).json({ error: 'Name and data are required' });
  }
  const stmt = db.prepare(
    'INSERT INTO projects (name, canvas_width, canvas_height, data, thumbnail) VALUES (?, ?, ?, ?, ?)'
  );
  const result = stmt.run(name, canvasWidth || 800, canvasHeight || 600, JSON.stringify(data), thumbnail || null);
  res.json({ id: result.lastInsertRowid, message: 'Project saved' });
});

// Update project
app.put('/api/projects/:id', (req, res) => {
  const { name, canvasWidth, canvasHeight, data, thumbnail } = req.body;
  const stmt = db.prepare(
    'UPDATE projects SET name = ?, canvas_width = ?, canvas_height = ?, data = ?, thumbnail = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  );
  stmt.run(name, canvasWidth || 800, canvasHeight || 600, JSON.stringify(data), thumbnail || null, req.params.id);
  res.json({ message: 'Project updated' });
});

// List projects
app.get('/api/projects', (req, res) => {
  const projects = db.prepare('SELECT id, name, canvas_width, canvas_height, thumbnail, created_at, updated_at FROM projects ORDER BY updated_at DESC').all();
  res.json(projects);
});

// Get project
app.get('/api/projects/:id', (req, res) => {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  project.data = JSON.parse(project.data);
  res.json(project);
});

// Delete project
app.delete('/api/projects/:id', (req, res) => {
  db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id);
  res.json({ message: 'Project deleted' });
});

// Export canvas as PNG (receives base64 data)
app.post('/api/export', (req, res) => {
  const { imageData } = req.body;
  if (!imageData) return res.status(400).json({ error: 'No image data' });
  const base64 = imageData.replace(/^data:image\/png;base64,/, '');
  const buffer = Buffer.from(base64, 'base64');
  const filename = `export-${Date.now()}.png`;
  const filepath = path.join(__dirname, 'uploads', filename);
  fs.writeFileSync(filepath, buffer);
  res.json({ url: `/uploads/${filename}`, filename });
});

app.listen(PORT, () => {
  console.log(`LayerCraft server running on http://localhost:${PORT}`);
});
