const express = require('express');
const router = express.Router();
const multer = require('multer');
const pdfParse = require('pdf-parse');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const authMiddleware = require('../middleware/authMiddleware');

const DATA_FILE = path.join(__dirname, '../data/pdfs.json');

const getPdfs = () => {
  if (!fs.existsSync(DATA_FILE)) return [];
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
};

const savePdfs = (pdfs) => fs.writeFileSync(DATA_FILE, JSON.stringify(pdfs, null, 2));

const storage = multer.diskStorage({
  destination: path.join(__dirname, '../uploads'),
  filename: (req, file, cb) => cb(null, `${uuidv4()}-${file.originalname}`),
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF files are allowed'));
  },
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

// POST /api/pdf/upload
router.post('/upload', authMiddleware, upload.single('pdf'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  try {
    const buffer = fs.readFileSync(req.file.path);
    const data = await pdfParse(buffer);

    const pdfRecord = {
      id: uuidv4(),
      userId: req.user.id,
      filename: req.file.originalname,
      storedName: req.file.filename,
      filePath: req.file.path,
      text: data.text,
      pages: data.numpages,
      uploadedAt: new Date().toISOString(),
    };

    const pdfs = getPdfs();
    pdfs.push(pdfRecord);
    savePdfs(pdfs);

    res.status(201).json({
      id: pdfRecord.id,
      filename: pdfRecord.filename,
      pages: pdfRecord.pages,
      uploadedAt: pdfRecord.uploadedAt,
    });
  } catch (err) {
    // Clean up uploaded file on error
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ error: 'Failed to process PDF: ' + err.message });
  }
});

// GET /api/pdf/list
router.get('/list', authMiddleware, (req, res) => {
  const pdfs = getPdfs()
    .filter((p) => p.userId === req.user.id)
    .map((p) => ({
      id: p.id,
      filename: p.filename,
      pages: p.pages,
      uploadedAt: p.uploadedAt,
    }));
  res.json(pdfs);
});

// DELETE /api/pdf/:id
router.delete('/:id', authMiddleware, (req, res) => {
  let pdfs = getPdfs();
  const pdf = pdfs.find((p) => p.id === req.params.id && p.userId === req.user.id);
  if (!pdf) return res.status(404).json({ error: 'PDF not found' });

  // Delete file from disk
  if (fs.existsSync(pdf.filePath)) fs.unlinkSync(pdf.filePath);

  pdfs = pdfs.filter((p) => p.id !== req.params.id);
  savePdfs(pdfs);
  res.json({ message: 'PDF deleted successfully' });
});

module.exports = router;
