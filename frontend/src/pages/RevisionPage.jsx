import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { aiRevisionPlan } from '../utils/api';
import './RevisionPage.css';

export default function RevisionPage() {
  const { pdfId }               = useParams();
  const navigate                = useNavigate();
  const [history, setHistory]   = useState(null);
  const [plan, setPlan]         = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [checked, setChecked]   = useState({});
  const [manualTopic, setManualTopic] = useState('');
  const [manualList, setManualList]   = useState([]);

  const pdfName = sessionStorage.getItem(`pdf-name-${pdfId}`) || 'Document';

  // Load quiz history from localStorage
  useEffect(() => {
    const raw = localStorage.getItem(`quiz-history-${pdfId}`);
    if (raw) {
      try { setHistory(JSON.parse(raw)); } catch { setHistory(null); }
    }
    // Load saved revision progress
    const savedChecked = localStorage.getItem(`revision-checked-${pdfId}`);
    if (savedChecked) {
      try { setChecked(JSON.parse(savedChecked)); } catch {}
    }
  }, [pdfId]);

  const weakTopics = history?.weakTopics || [];
  const allTopics  = [...weakTopics, ...manualList];

  const toggleCheck = (key) => {
    const updated = { ...checked, [key]: !checked[key] };
    setChecked(updated);
    localStorage.setItem(`revision-checked-${pdfId}`, JSON.stringify(updated));
  };

  const addManualTopic = () => {
    const t = manualTopic.trim();
    if (!t || manualList.includes(t)) return;
    setManualList((l) => [...l, t]);
    setManualTopic('');
  };

  const generatePlan = async () => {
    setError('');
    setPlan(null);
    setLoading(true);
    try {
      const res = await aiRevisionPlan({ pdfId, weakTopics: allTopics });
      setPlan(res.data.plan);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate revision plan. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const totalTasks   = plan?.days?.reduce((a, d) => a + d.tasks.length, 0) || 0;
  const doneTasks    = Object.values(checked).filter(Boolean).length;
  const progressPct  = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/dashboard')} id="revision-back-btn">
          ← Back
        </button>
        <div>
          <div className="explain-badge-row">
            <span className="badge badge-purple">📅 Revision Planner</span>
            <span className="explain-pdf-name">📄 {pdfName}</span>
          </div>
          <h1 style={{ marginTop: 8 }}>
            Smart <span className="gradient-text">Revision</span> Plan
          </h1>
          <p style={{ color: 'var(--text-muted)', marginTop: 4 }}>
            AI detects your weak topics and builds a personalized revision schedule
          </p>
        </div>
      </div>

      {/* Weak Topics Panel */}
      <div className="glass-card revision-topics-card">
        <div className="revision-topics-header">
          <h3>📋 Topics to Revise</h3>
          {history && (
            <span className="badge badge-cyan">
              From quiz on {new Date(history.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </span>
          )}
        </div>

        {weakTopics.length === 0 && manualList.length === 0 && !history && (
          <div className="revision-no-history">
            <span className="revision-icon">🎯</span>
            <p><strong>No quiz history found for this document.</strong></p>
            <p style={{ fontSize: '0.85rem' }}>Take a quiz first to auto-detect weak topics, or add topics manually below.</p>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => { sessionStorage.setItem(`pdf-name-${pdfId}`, pdfName); navigate(`/quiz/${pdfId}`); }}
            >
              🎯 Take a Quiz First
            </button>
          </div>
        )}

        {weakTopics.length > 0 && (
          <div className="revision-weak-list">
            <p className="revision-list-label">⚠️ Detected weak areas from your last quiz:</p>
            <div className="revision-chips">
              {weakTopics.map((t, i) => (
                <span key={i} className="revision-chip weak">{t}</span>
              ))}
            </div>
          </div>
        )}

        {manualList.length > 0 && (
          <div className="revision-weak-list">
            <p className="revision-list-label">✏️ Manually added:</p>
            <div className="revision-chips">
              {manualList.map((t, i) => (
                <span key={i} className="revision-chip manual">
                  {t}
                  <button className="chip-remove" onClick={() => setManualList((l) => l.filter((_, j) => j !== i))}>×</button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Manual topic input */}
        <div className="revision-manual-add">
          <input
            id="manual-topic-input"
            type="text"
            className="form-input"
            placeholder="Add a topic manually…"
            value={manualTopic}
            onChange={(e) => setManualTopic(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addManualTopic()}
          />
          <button className="btn btn-secondary btn-sm" onClick={addManualTopic} id="add-topic-btn">
            + Add
          </button>
        </div>

        <button
          id="generate-revision-btn"
          className="btn btn-primary"
          onClick={generatePlan}
          disabled={loading}
          style={{ marginTop: 16, alignSelf: 'flex-start' }}
        >
          {loading ? <><div className="spinner" /> Building Plan…</> : '📅 Generate Revision Plan'}
        </button>
      </div>

      {/* Error */}
      {error && <div className="alert alert-error" style={{ marginTop: 20 }}>⚠️ {error}</div>}

      {/* Loading */}
      {loading && (
        <div className="glass-card revision-loading anim-fade-in">
          <div className="spinner spinner-lg" />
          <p>Building your personalized revision schedule…</p>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>This may take up to 30s</p>
        </div>
      )}

      {/* Plan */}
      {plan && !loading && (
        <div className="revision-plan anim-fade-up">
          {/* Progress Bar */}
          {totalTasks > 0 && (
            <div className="glass-card revision-progress-card">
              <div className="revision-progress-header">
                <span className="revision-progress-label">Overall Progress</span>
                <span className="revision-progress-pct">{doneTasks}/{totalTasks} tasks — {progressPct}%</span>
              </div>
              <div className="revision-progress-bar">
                <div className="revision-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          )}

          {/* Tip */}
          {plan.tip && (
            <div className="glass-card revision-tip">
              <span className="revision-tip-icon">💡</span>
              <p>{plan.tip}</p>
            </div>
          )}

          {/* Day cards */}
          <div className="revision-timeline">
            {plan.days?.map((day, di) => {
              const dayDone = day.tasks.filter((_, ti) => checked[`${di}-${ti}`]).length;
              const dayPct  = Math.round((dayDone / day.tasks.length) * 100);
              return (
                <div key={di} className={`glass-card revision-day-card ${dayPct === 100 ? 'completed' : ''}`} style={{ animationDelay: `${di * 0.08}s` }}>
                  <div className="revision-day-marker">
                    <div className="revision-day-circle">
                      {dayPct === 100 ? '✓' : day.day}
                    </div>
                    {di < plan.days.length - 1 && <div className="revision-day-line" />}
                  </div>
                  <div className="revision-day-content">
                    <div className="revision-day-header">
                      <div>
                        <h3 className="revision-day-title">{day.title}</h3>
                        <p className="revision-day-focus">{day.focus}</p>
                      </div>
                      <div className="revision-day-meta">
                        <span className="badge badge-cyan">⏱ {day.duration}</span>
                        <span className={`badge ${dayPct === 100 ? 'badge-green' : 'badge-purple'}`}>
                          {dayDone}/{day.tasks.length}
                        </span>
                      </div>
                    </div>
                    <div className="revision-task-list">
                      {day.tasks.map((task, ti) => {
                        const key = `${di}-${ti}`;
                        return (
                          <label key={ti} className={`revision-task ${checked[key] ? 'done' : ''}`} htmlFor={`task-${key}`}>
                            <input
                              id={`task-${key}`}
                              type="checkbox"
                              checked={!!checked[key]}
                              onChange={() => toggleCheck(key)}
                            />
                            <span className="revision-task-text">{task}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="revision-footer">
            <button className="btn btn-ghost btn-sm" onClick={() => setPlan(null)}>
              ← Edit Topics
            </button>
            <button className="btn btn-primary btn-sm" onClick={generatePlan}>
              🔄 Regenerate
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
