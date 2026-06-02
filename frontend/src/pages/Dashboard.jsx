import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { pdfList, pdfUpload, pdfDelete } from '../utils/api';
import './Dashboard.css';

export default function Dashboard() {
  const [pdfs, setPdfs]           = useState([]);
  const [loading, setLoading]     = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError]         = useState('');
  const [success, setSuccess]     = useState('');
  const [dragOver, setDragOver]   = useState(false);
  const fileRef                   = useRef();
  const navigate                  = useNavigate();
  const user                      = JSON.parse(localStorage.getItem('user') || '{}');

  const fetchPdfs = async () => {
    try {
      const res = await pdfList();
      setPdfs(res.data);
    } catch {
      setError('Failed to load PDFs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPdfs(); }, []);

  const handleUpload = async (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setError('Only PDF files are allowed.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('File must be under 20 MB.');
      return;
    }
    setError('');
    setSuccess('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('pdf', file);
      await pdfUpload(fd);
      setSuccess(`"${file.name}" uploaded successfully!`);
      await fetchPdfs();
    } catch (err) {
      setError(err.response?.data?.error || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      await pdfDelete(id);
      setPdfs((p) => p.filter((x) => x.id !== id));
    } catch {
      setError('Failed to delete PDF.');
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleUpload(e.dataTransfer.files[0]);
  };

  const formatDate = (iso) =>
    new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header dash-header">
        <div>
          <h1>Welcome back, <span className="gradient-text">{user.name?.split(' ')[0] || 'there'}</span> 👋</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: 6 }}>
            Upload your study material and start learning with AI
          </p>
        </div>
        <button
          id="upload-trigger-btn"
          className="btn btn-primary btn-lg"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? <><div className="spinner" /> Uploading…</> : '+ Upload PDF'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf"
          style={{ display: 'none' }}
          id="pdf-file-input"
          onChange={(e) => handleUpload(e.target.files[0])}
        />
      </div>

      {/* Alerts */}
      {error   && <div className="alert alert-error"   style={{ marginBottom: 20 }}>⚠️ {error}</div>}
      {success && <div className="alert alert-success" style={{ marginBottom: 20 }}>✅ {success}</div>}

      {/* Drop Zone */}
      <div
        className={`drop-zone glass-card ${dragOver ? 'drag-active' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => fileRef.current?.click()}
        id="drop-zone"
      >
        <div className="drop-icon">{uploading ? <div className="spinner spinner-lg" /> : '📄'}</div>
        <p className="drop-title">
          {uploading ? 'Processing your PDF…' : 'Drop a PDF here, or click to browse'}
        </p>
        <p className="drop-sub">Supports PDF up to 20 MB</p>
      </div>

      {/* PDF Grid */}
      {loading ? (
        <div className="dash-loading">
          <div className="spinner spinner-lg" />
          <p>Loading your documents…</p>
        </div>
      ) : pdfs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📚</div>
          <h3>No documents yet</h3>
          <p>Upload your first PDF to get started with AI-powered study tools</p>
        </div>
      ) : (
        <>
          <div className="dash-section-title">
            <span>Your Documents</span>
            <span className="badge badge-purple">{pdfs.length} file{pdfs.length !== 1 ? 's' : ''}</span>
          </div>
          <div className="pdf-grid">
            {pdfs.map((pdf, i) => (
              <div
                key={pdf.id}
                className="pdf-card glass-card anim-fade-up"
                style={{ animationDelay: `${i * 0.06}s` }}
              >
                <div className="pdf-card-top">
                  <div className="pdf-icon">📄</div>
                  <div className="pdf-info">
                    <h4 className="pdf-name" title={pdf.filename}>{pdf.filename}</h4>
                    <div className="pdf-meta">
                      <span className="badge badge-cyan">{pdf.pages} pages</span>
                      <span className="pdf-date">{formatDate(pdf.uploadedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="pdf-actions">
                  <button
                    id={`chat-btn-${pdf.id}`}
                    className="btn btn-primary btn-sm"
                    onClick={() => { sessionStorage.setItem(`pdf-name-${pdf.id}`, pdf.filename); navigate(`/chat/${pdf.id}`); }}
                    title="Chat with this PDF"
                  >
                    💬 Chat
                  </button>
                  <button
                    id={`explain-btn-${pdf.id}`}
                    className="btn btn-secondary btn-sm"
                    onClick={() => { sessionStorage.setItem(`pdf-name-${pdf.id}`, pdf.filename); navigate(`/explain/${pdf.id}`); }}
                    title="Get simple explanation"
                  >
                    ✨ Explain
                  </button>
                  <button
                    id={`quiz-btn-${pdf.id}`}
                    className="btn btn-secondary btn-sm"
                    onClick={() => { sessionStorage.setItem(`pdf-name-${pdf.id}`, pdf.filename); navigate(`/quiz/${pdf.id}`); }}
                    title="Generate quiz"
                  >
                    🎯 Quiz
                  </button>
                  <button
                    id={`mood-btn-${pdf.id}`}
                    className="btn btn-secondary btn-sm"
                    onClick={() => { sessionStorage.setItem(`pdf-name-${pdf.id}`, pdf.filename); navigate(`/mood/${pdf.id}`); }}
                    title="Mood-based study plan"
                  >
                    🧠 Mood
                  </button>
                  <button
                    id={`revise-btn-${pdf.id}`}
                    className="btn btn-secondary btn-sm"
                    onClick={() => { sessionStorage.setItem(`pdf-name-${pdf.id}`, pdf.filename); navigate(`/revise/${pdf.id}`); }}
                    title="Smart revision planner"
                  >
                    📅 Revise
                  </button>
                  <button
                    id={`delete-btn-${pdf.id}`}
                    className="btn btn-danger btn-icon"
                    onClick={() => handleDelete(pdf.id, pdf.filename)}
                    title="Delete"
                  >
                    🗑
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
