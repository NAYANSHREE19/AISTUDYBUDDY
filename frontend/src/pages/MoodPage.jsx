import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { aiMoodPlan } from '../utils/api';
import './MoodPage.css';

function renderMarkdown(text) {
  const lines = text.split('\n');
  const output = [];
  let inList = false;
  for (const line of lines) {
    const listMatch = line.match(/^[-*]\s+(.+)$/);
    const numMatch  = line.match(/^\d+\.\s+(.+)$/);
    if (listMatch) {
      if (inList === 'ol') { output.push('</ol>'); inList = false; }
      if (!inList) { output.push('<ul>'); inList = 'ul'; }
      output.push(`<li>${listMatch[1]}</li>`);
    } else if (numMatch) {
      if (inList === 'ul') { output.push('</ul>'); inList = false; }
      if (!inList) { output.push('<ol>'); inList = 'ol'; }
      output.push(`<li>${numMatch[1]}</li>`);
    } else if (line.trim() === '') {
      // blank line — don't close list, just skip
      if (!inList) output.push(line);
    } else {
      if (inList) { output.push(`</${inList}>`); inList = false; }
      output.push(line);
    }
  }
  if (inList) output.push(`</${inList}>`);
  return output.join('\n')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\n\n+/g, '</p><p>')
    .replace(/\n/g, '<br/>');
}

const MOODS = [
  {
    id: 'tired',
    emoji: '😴',
    label: 'Tired',
    sub: 'Short & sweet summaries',
    color: '#94a3b8',
    glow: 'rgba(148,163,184,0.3)',
    grad: 'linear-gradient(135deg, #475569, #94a3b8)',
    bg: 'rgba(148,163,184,0.08)',
    border: 'rgba(148,163,184,0.3)',
  },
  {
    id: 'stressed',
    emoji: '😰',
    label: 'Stressed',
    sub: 'Calm & prioritized',
    color: '#f87171',
    glow: 'rgba(248,113,113,0.3)',
    grad: 'linear-gradient(135deg, #ef4444, #f87171)',
    bg: 'rgba(248,113,113,0.08)',
    border: 'rgba(248,113,113,0.3)',
  },
  {
    id: 'motivated',
    emoji: '🔥',
    label: 'Motivated',
    sub: 'Deep dive & challenge',
    color: '#34d399',
    glow: 'rgba(52,211,153,0.3)',
    grad: 'linear-gradient(135deg, #10b981, #34d399)',
    bg: 'rgba(52,211,153,0.08)',
    border: 'rgba(52,211,153,0.3)',
  },
  {
    id: 'confused',
    emoji: '😕',
    label: 'Confused',
    sub: 'Step-by-step from basics',
    color: '#fbbf24',
    glow: 'rgba(251,191,36,0.3)',
    grad: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
    bg: 'rgba(251,191,36,0.08)',
    border: 'rgba(251,191,36,0.3)',
  },
];

export default function MoodPage() {
  const { pdfId }              = useParams();
  const navigate               = useNavigate();
  const [mood, setMood]        = useState(() => localStorage.getItem('last-mood') || null);
  const [topic, setTopic]      = useState('');
  const [plan, setPlan]        = useState('');
  const [loading, setLoading]  = useState(false);
  const [error, setError]      = useState('');

  const pdfName = sessionStorage.getItem(`pdf-name-${pdfId}`) || 'Document';
  const selectedMood = MOODS.find((m) => m.id === mood);

  const handleMoodSelect = (id) => {
    setMood(id);
    localStorage.setItem('last-mood', id);
    setPlan('');
    setError('');
  };

  const generate = async () => {
    if (!mood) return;
    setError('');
    setPlan('');
    setLoading(true);
    try {
      const res = await aiMoodPlan({ pdfId, mood, topic: topic.trim() || undefined });
      setPlan(res.data.plan);
    } catch (err) {
      // Show the actual error from the server, or a helpful timeout message
      if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
        setError('The AI took too long to respond. The free models are busy — please try again in a moment.');
      } else {
        setError(err.response?.data?.error || err.message || 'Failed to generate study plan. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/dashboard')} id="mood-back-btn">
          ← Back
        </button>
        <div>
          <div className="explain-badge-row">
            <span className="badge badge-purple">🧠 Mood Study</span>
            <span className="explain-pdf-name">📄 {pdfName}</span>
          </div>
          <h1 style={{ marginTop: 8 }}>
            How are you <span className="gradient-text">feeling</span> today?
          </h1>
          <p style={{ color: 'var(--text-muted)', marginTop: 4 }}>
            Your AI tutor adapts to your energy — select your mood and get a personalized study plan
          </p>
        </div>
      </div>

      {/* Mood Cards */}
      <div className="mood-grid">
        {MOODS.map((m) => (
          <button
            key={m.id}
            id={`mood-${m.id}`}
            className={`mood-card glass-card ${mood === m.id ? 'selected' : ''}`}
            style={{
              '--mood-color': m.color,
              '--mood-glow': m.glow,
              '--mood-bg': m.bg,
              '--mood-border': m.border,
              '--mood-grad': m.grad,
            }}
            onClick={() => handleMoodSelect(m.id)}
          >
            <div className="mood-emoji">{m.emoji}</div>
            <div className="mood-label">{m.label}</div>
            <div className="mood-sub">{m.sub}</div>
            {mood === m.id && <div className="mood-selected-ring" />}
          </button>
        ))}
      </div>

      {/* Topic Input */}
      {mood && (
        <div className="glass-card mood-input-card anim-fade-up" style={{ '--mood-color': selectedMood?.color }}>
          <div className="mood-input-header">
            <span className="mood-input-label">
              {selectedMood?.emoji} {selectedMood?.label} mode selected
            </span>
            <span className="mood-input-hint">What topic do you want to study? (optional)</span>
          </div>
          <div className="mood-input-row">
            <input
              id="mood-topic-input"
              type="text"
              className="form-input"
              placeholder="e.g. photosynthesis, World War II, Newton's laws… (blank = full overview)"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
              disabled={loading}
            />
            <button
              id="mood-generate-btn"
              className="btn btn-primary mood-generate-btn"
              onClick={generate}
              disabled={loading}
              style={{ '--mood-color': selectedMood?.color, '--mood-glow': selectedMood?.glow }}
            >
              {loading ? <><div className="spinner" /> Adapting…</> : '🧠 Study Now'}
            </button>
          </div>
        </div>
      )}

      {/* No mood selected prompt */}
      {!mood && (
        <div className="mood-empty">
          <p>☝️ Select your mood above to get your personalized study experience</p>
        </div>
      )}

      {/* Error */}
      {error && <div className="alert alert-error" style={{ marginTop: 20 }}>⚠️ {error}</div>}

      {/* Loading */}
      {loading && (
        <div className="glass-card mood-loading anim-fade-in">
          <div className="spinner spinner-lg" />
          <p>Crafting your {selectedMood?.label?.toLowerCase()} study plan…</p>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Free AI models can take 30–90s when busy — please wait ✨
          </p>
        </div>
      )}

      {/* Result */}
      {plan && !loading && (
        <div
          className="glass-card mood-result anim-fade-up"
          style={{ '--mood-color': selectedMood?.color, '--mood-border': selectedMood?.border, '--mood-bg': selectedMood?.bg }}
        >
          <div className="mood-result-header">
            <div className="mood-result-title">
              <span className="mood-result-emoji">{selectedMood?.emoji}</span>
              <div>
                <h3>{selectedMood?.label} Study Plan</h3>
                <span className="mood-result-sub">Personalized for your current energy</span>
              </div>
            </div>
            <button
              id="copy-mood-btn"
              className="btn btn-ghost btn-sm"
              onClick={() => navigator.clipboard.writeText(plan)}
            >
              📋 Copy
            </button>
          </div>
          <div
            className="markdown-content mood-content"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(plan) }}
          />
          <div className="mood-result-footer">
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => { setPlan(''); setMood(null); }}
            >
              ← Change Mood
            </button>
            <button className="btn btn-primary btn-sm" onClick={generate}>
              🔄 Regenerate
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
