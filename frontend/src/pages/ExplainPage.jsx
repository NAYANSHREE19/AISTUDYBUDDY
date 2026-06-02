import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { aiExplain } from '../utils/api';
import './ExplainPage.css';

function renderMarkdown(text) {
  // Process line by line for correct list grouping
  const lines = text.split('\n');
  const output = [];
  let inList = false;

  for (const line of lines) {
    const listMatch    = line.match(/^[-*]\s+(.+)$/);
    const numberedMatch = line.match(/^\d+\.\s+(.+)$/);

    if (listMatch) {
      if (inList === 'ol') { output.push('</ol>'); inList = false; }
      if (!inList) { output.push('<ul>'); inList = 'ul'; }
      output.push(`<li>${listMatch[1]}</li>`);
    } else if (numberedMatch) {
      if (inList === 'ul') { output.push('</ul>'); inList = false; }
      if (!inList) { output.push('<ol>'); inList = 'ol'; }
      output.push(`<li>${numberedMatch[1]}</li>`);
    } else if (line.trim() === '') {
      // blank line — don't break the list, just skip it
      if (!inList) output.push(line);
    } else {
      if (inList) { output.push(inList === 'ol' ? '</ol>' : '</ul>'); inList = false; }
      output.push(line);
    }
  }
  if (inList) output.push(inList === 'ol' ? '</ol>' : '</ul>');

  return output.join('\n')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\n\n+/g, '</p><p>')
    .replace(/\n/g, '<br/>');
}

const PRESETS = [
  { label: '📖 Overview',        value: 'the main concepts and overview' },
  { label: '🔑 Key Terms',       value: 'the key terms and definitions' },
  { label: '📊 Summary',         value: 'a concise summary of everything' },
  { label: '🔗 How it connects', value: 'how all the concepts connect together' },
];

export default function ExplainPage() {
  const { pdfId }            = useParams();
  const navigate             = useNavigate();
  const [topic, setTopic]    = useState('');
  const [result, setResult]  = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]    = useState('');
  const [eli5, setEli5]      = useState(false);

  const pdfName = sessionStorage.getItem(`pdf-name-${pdfId}`) || 'Document';

  const explain = async (topicOverride) => {
    const t = topicOverride ?? topic;
    setError('');
    setResult('');
    setLoading(true);
    try {
      const res = await aiExplain({ pdfId, topic: t || undefined, eli5 });
      setResult(res.data.explanation);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate explanation. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header explain-header">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/dashboard')} id="explain-back-btn">
          ← Back
        </button>
        <div>
          <div className="explain-badge-row">
            <span className="badge badge-purple">✨ Simple Mode</span>
            <span className="explain-pdf-name">📄 {pdfName}</span>
          </div>
          <h1 style={{ marginTop: 8 }}>Explain It Simply</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: 4 }}>
            Get a clear, jargon-free explanation of any topic from your document
          </p>
        </div>
      </div>

      {/* ELI5 Toggle + Input */}
      <div className="glass-card explain-input-card">

        {/* ELI5 Mode Toggle */}
        <div className="eli5-toggle-row">
          <button
            id="eli5-toggle-btn"
            className={`eli5-toggle-btn ${eli5 ? 'active' : ''}`}
            onClick={() => setEli5((v) => !v)}
            title="Explain Like I'm 5 — ultra-simple, fun language"
          >
            <span className="eli5-icon">🧸</span>
            <span className="eli5-label">Explain Like I'm 5</span>
            <span className={`eli5-pill ${eli5 ? 'on' : 'off'}`}>{eli5 ? 'ON' : 'OFF'}</span>
          </button>
          {eli5 && (
            <span className="eli5-hint anim-fade-in">
              AI will use super simple words, fun analogies &amp; emojis 🎉
            </span>
          )}
        </div>

        <div className="explain-input-row">
          <input
            id="explain-topic-input"
            type="text"
            className="form-input"
            placeholder="What topic should I explain? (or leave blank for full overview)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && explain()}
            disabled={loading}
          />
          <button
            id="explain-btn"
            className={`btn ${eli5 ? 'btn-eli5' : 'btn-primary'}`}
            onClick={() => explain()}
            disabled={loading}
            style={{ flexShrink: 0 }}
          >
            {loading
              ? <><div className="spinner" /> Explaining…</>
              : eli5 ? '🧸 ELI5 Explain' : '✨ Explain'}
          </button>
        </div>

        {/* Preset chips */}
        <div className="explain-presets">
          <span className="explain-presets-label">Quick topics:</span>
          {PRESETS.map((p) => (
            <button
              key={p.value}
              id={`preset-${p.label.replace(/\W/g, '')}`}
              className="suggestion-chip"
              onClick={() => { setTopic(p.value); explain(p.value); }}
              disabled={loading}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error */}
      {error && <div className="alert alert-error" style={{ marginTop: 20 }}>⚠️ {error}</div>}

      {/* Loading skeleton */}
      {loading && (
        <div className="glass-card explain-result-card">
          <div className="explain-loading">
            <div className="spinner spinner-lg" />
            <p>{eli5 ? 'Making it super simple for you…' : 'Generating your simplified explanation…'}</p>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>This may take up to 60s if the AI is busy — hang tight!</p>
          </div>
        </div>
      )}

      {/* Result */}
      {result && !loading && (
        <div className={`glass-card explain-result-card anim-fade-up ${eli5 ? 'eli5-result' : ''}`}>
          <div className="explain-result-header">
            <h3>{eli5 ? '🧸 Kid-Friendly Explanation' : '✨ Simplified Explanation'}</h3>
            <button
              id="copy-explain-btn"
              className="btn btn-ghost btn-sm"
              onClick={() => navigator.clipboard.writeText(result)}
            >
              📋 Copy
            </button>
          </div>
          {eli5 && (
            <div className="eli5-result-badge">
              🧒 Written for a 5-year-old
            </div>
          )}
          <div
            className="markdown-content"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(result) }}
          />
        </div>
      )}

      {/* Empty state */}
      {!result && !loading && !error && (
        <div className="explain-empty">
          <div className="explain-empty-icon">{eli5 ? '🧸' : '✨'}</div>
          <p>
            {eli5
              ? 'ELI5 Mode is ON! Type a topic and get a super simple, fun explanation 🎉'
              : 'Enter a topic above or pick a quick preset to get a simple explanation'}
          </p>
        </div>
      )}
    </div>
  );
}
