import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { aiQuiz } from '../utils/api';
import './QuizPage.css';

// ── Leaderboard helpers ─────────────────────────────────────
function getLeaderboard(pdfId) {
  try { return JSON.parse(localStorage.getItem(`lb-${pdfId}`) || '[]'); } catch { return []; }
}
function saveLeaderboard(pdfId, entry) {
  const lb = getLeaderboard(pdfId);
  lb.push(entry);
  lb.sort((a, b) => b.xp - a.xp);
  const top5 = lb.slice(0, 5);
  localStorage.setItem(`lb-${pdfId}`, JSON.stringify(top5));
  return top5;
}

// ── Timer Ring (SVG conic) ──────────────────────────────────
function TimerRing({ seconds, total, color }) {
  const pct = seconds / total;
  const r = 28, cx = 32, cy = 32;
  const circ = 2 * Math.PI * r;
  const dash  = circ * pct;
  const urgency = pct < 0.3 ? '#ef4444' : pct < 0.6 ? '#f59e0b' : color || '#06b6d4';

  return (
    <svg className="timer-ring" width={64} height={64} viewBox="0 0 64 64">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={5} />
      <circle
        cx={cx} cy={cy} r={r} fill="none"
        stroke={urgency}
        strokeWidth={5}
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform="rotate(-90 32 32)"
        style={{ transition: 'stroke-dasharray 1s linear, stroke 0.3s' }}
      />
      <text x={cx} y={cy + 5} textAnchor="middle" fill={urgency} fontSize="13" fontWeight="800" fontFamily="Inter,sans-serif">
        {seconds}
      </text>
    </svg>
  );
}

export default function QuizPage() {
  const { pdfId }                   = useParams();
  const navigate                    = useNavigate();
  const [count, setCount]           = useState(5);
  const [quiz, setQuiz]             = useState([]);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');
  const [answers, setAnswers]       = useState({});
  const [submitted, setSubmitted]   = useState(false);
  const [current, setCurrent]       = useState(0);

  // Battle mode
  const [battleMode, setBattleMode]   = useState(false);
  const [timeLeft, setTimeLeft]       = useState(30);
  const [xp, setXp]                   = useState(0);
  const [streak, setStreak]           = useState(0);
  const [maxStreak, setMaxStreak]     = useState(0);
  const [leaderboard, setLeaderboard] = useState([]);
  const [flashClass, setFlashClass]   = useState('');
  const timerRef                      = useRef(null);
  const TIME_PER_Q = 30;

  const pdfName = sessionStorage.getItem(`pdf-name-${pdfId}`) || 'Document';

  // ── Timer logic ─────────────────────────────────────────────
  const clearTimer = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    setTimeLeft(TIME_PER_Q);
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearTimer();
          // Auto-advance on time out
          setCurrent((c) => {
            if (c < quiz.length - 1) { startTimer(); return c + 1; }
            return c;
          });
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  }, [clearTimer, quiz.length]);

  useEffect(() => {
    if (battleMode && quiz.length > 0 && !submitted) {
      startTimer();
    }
    return clearTimer;
  }, [battleMode, quiz, submitted, current, startTimer, clearTimer]);

  useEffect(() => { if (submitted) clearTimer(); }, [submitted, clearTimer]);

  // ── Generate Quiz ───────────────────────────────────────────
  const generateQuiz = async () => {
    setError('');
    setQuiz([]);
    setAnswers({});
    setSubmitted(false);
    setCurrent(0);
    setXp(0);
    setStreak(0);
    setMaxStreak(0);
    setLoading(true);
    try {
      const res = await aiQuiz({ pdfId, count });
      if (!res.data.quiz?.length) throw new Error('No questions returned');
      setQuiz(res.data.quiz);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate quiz. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ── Answer selection ────────────────────────────────────────
  const selectAnswer = (qIdx, option) => {
    if (submitted || answers[qIdx]) return; // no change after answered in battle
    setAnswers((a) => ({ ...a, [qIdx]: option }));

    if (battleMode) {
      const isCorrect = option === quiz[qIdx].answer;
      const timeBonus = isCorrect ? Math.max(0, timeLeft) * 2 : 0;
      const earnedXp  = isCorrect ? 10 + timeBonus : 0;

      if (isCorrect) {
        setXp((x) => x + earnedXp);
        setStreak((s) => { const ns = s + 1; setMaxStreak((m) => Math.max(m, ns)); return ns; });
        setFlashClass('flash-correct');
      } else {
        setStreak(0);
        setFlashClass('flash-wrong');
      }
      setTimeout(() => setFlashClass(''), 600);

      // Auto-advance after 1.2s
      clearTimer();
      setTimeout(() => {
        setCurrent((c) => {
          if (c < quiz.length - 1) { startTimer(); return c + 1; }
          return c;
        });
      }, 1200);
    }
  };

  // ── Submit ──────────────────────────────────────────────────
  const submitQuiz = () => {
    if (Object.keys(answers).length < quiz.length) {
      if (!window.confirm(`You've only answered ${Object.keys(answers).length}/${quiz.length} questions. Submit anyway?`)) return;
    }
    clearTimer();
    setSubmitted(true);
    setCurrent(0);

    // Save quiz history for Revision Planner
    const weakTopics = quiz
      .filter((q, i) => answers[i] !== q.answer)
      .map((q) => q.question.slice(0, 120));

    localStorage.setItem(`quiz-history-${pdfId}`, JSON.stringify({
      pdfId,
      weakTopics,
      score: quiz.filter((q, i) => answers[i] === q.answer).length,
      total: quiz.length,
      date:  new Date().toISOString(),
    }));

    if (battleMode) {
      const entry = {
        xp,
        streak: maxStreak,
        score: quiz.filter((q, i) => answers[i] === q.answer).length,
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      };
      const lb = saveLeaderboard(pdfId, entry);
      setLeaderboard(lb);
    }
  };

  const score = submitted ? quiz.filter((q, i) => answers[i] === q.answer).length : 0;
  const pct   = submitted ? Math.round((score / quiz.length) * 100) : 0;

  const getGrade = (p) => {
    if (p >= 90) return { label: 'Excellent! 🏆', color: '#10b981' };
    if (p >= 75) return { label: 'Great Job! 🌟', color: '#06b6d4' };
    if (p >= 60) return { label: 'Good Effort! 👍', color: '#f59e0b' };
    return { label: 'Keep Studying! 📚', color: '#ef4444' };
  };
  const grade = getGrade(pct);

  const userRank = leaderboard.findIndex((e) => e.xp === xp && e.date === new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + 1;

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header quiz-header">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/dashboard')} id="quiz-back-btn">
          ← Back
        </button>
        <div>
          <div className="explain-badge-row">
            <span className="badge badge-purple">{battleMode ? '⚔️ Battle Mode' : '🎯 Quiz Mode'}</span>
            <span className="explain-pdf-name">📄 {pdfName}</span>
          </div>
          <h1 style={{ marginTop: 8 }}>{battleMode ? 'Quiz Battle' : 'Quiz Generator'}</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: 4 }}>
            {battleMode ? 'Race the clock, earn XP, build streaks!' : 'Test your understanding with AI-generated questions'}
          </p>
        </div>
      </div>

      {/* Config panel */}
      {quiz.length === 0 && !loading && (
        <div className="glass-card quiz-config anim-fade-up">
          <div className="quiz-config-inner">
            <div>
              <h3>Configure your quiz</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: 4 }}>Choose how many questions you want</p>
            </div>
            <div className="quiz-count-row">
              {[3, 5, 10, 15].map((n) => (
                <button key={n} id={`count-${n}`} className={`quiz-count-btn ${count === n ? 'active' : ''}`} onClick={() => setCount(n)}>
                  {n} Qs
                </button>
              ))}
            </div>

            {/* Battle Mode toggle */}
            <div className="battle-toggle-row">
              <button
                id="battle-mode-toggle"
                className={`battle-toggle-btn ${battleMode ? 'active' : ''}`}
                onClick={() => setBattleMode((v) => !v)}
              >
                <span>⚔️</span>
                <span className="battle-toggle-label">Battle Mode</span>
                <span className={`battle-toggle-pill ${battleMode ? 'on' : 'off'}`}>{battleMode ? 'ON' : 'OFF'}</span>
              </button>
              {battleMode && (
                <span className="battle-toggle-hint anim-fade-in">
                  30s per question · Earn XP · Build streaks · Compete on leaderboard
                </span>
              )}
            </div>

            <button id="generate-quiz-btn" className="btn btn-primary btn-lg" onClick={generateQuiz} disabled={loading}>
              {battleMode ? '⚔️ Start Battle!' : '🎯 Generate Quiz'}
            </button>
          </div>
        </div>
      )}

      {/* Error */}
      {error && <div className="alert alert-error" style={{ marginTop: 20 }}>⚠️ {error}</div>}

      {/* Loading */}
      {loading && (
        <div className="glass-card quiz-loading">
          <div className="spinner spinner-lg" />
          <p>Generating {count} questions from your document…</p>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>This may take up to 60s if the AI is busy — hang tight!</p>
        </div>
      )}

      {/* Score card (after submit) */}
      {submitted && (
        <div className="glass-card score-card anim-fade-up">
          <div className="score-circle" style={{ '--score-color': grade.color }}>
            <span className="score-pct">{pct}%</span>
            <span className="score-label">{score}/{quiz.length}</span>
          </div>
          <div className="score-info">
            <h2 style={{ color: grade.color }}>{grade.label}</h2>
            <p style={{ color: 'var(--text-muted)' }}>You got {score} out of {quiz.length} questions correct</p>

            {battleMode && (
              <div className="battle-result-stats">
                <div className="battle-stat">
                  <span className="battle-stat-icon">⚡</span>
                  <span className="battle-stat-val">{xp}</span>
                  <span className="battle-stat-label">XP Earned</span>
                </div>
                <div className="battle-stat">
                  <span className="battle-stat-icon">🔥</span>
                  <span className="battle-stat-val">{maxStreak}</span>
                  <span className="battle-stat-label">Best Streak</span>
                </div>
                {userRank > 0 && (
                  <div className="battle-stat">
                    <span className="battle-stat-icon">🏆</span>
                    <span className="battle-stat-val">#{userRank}</span>
                    <span className="battle-stat-label">Rank</span>
                  </div>
                )}
              </div>
            )}

            <div className="score-actions">
              <button id="retake-quiz-btn" className="btn btn-primary" onClick={() => { setAnswers({}); setSubmitted(false); setCurrent(0); setXp(0); setStreak(0); setMaxStreak(0); }}>
                🔄 Retake Quiz
              </button>
              <button id="new-quiz-btn" className="btn btn-secondary" onClick={() => { setQuiz([]); setAnswers({}); setSubmitted(false); setXp(0); setStreak(0); setMaxStreak(0); }}>
                ✨ New Quiz
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => { sessionStorage.setItem(`pdf-name-${pdfId}`, pdfName); navigate(`/revise/${pdfId}`); }}>
                📅 View Revision Plan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leaderboard (battle mode, after submit) */}
      {submitted && battleMode && leaderboard.length > 0 && (
        <div className="glass-card leaderboard-card anim-fade-up">
          <h3 className="leaderboard-title">🏆 Leaderboard</h3>
          <div className="leaderboard-list">
            {leaderboard.map((entry, i) => (
              <div key={i} className={`leaderboard-entry ${i === 0 ? 'top' : ''}`}>
                <span className="lb-rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}</span>
                <div className="lb-info">
                  <span className="lb-date">{entry.date}</span>
                  <span className="lb-score">{entry.score}/{quiz.length} correct</span>
                </div>
                <div className="lb-right">
                  <span className="lb-streak">🔥 {entry.streak}</span>
                  <span className="lb-xp">⚡ {entry.xp} XP</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quiz questions */}
      {quiz.length > 0 && !loading && (
        <div className={`quiz-body ${flashClass}`}>
          {/* Battle HUD */}
          {battleMode && !submitted && (
            <div className="battle-hud glass-card">
              <TimerRing seconds={timeLeft} total={TIME_PER_Q} />
              <div className="battle-hud-stats">
                <div className="hud-stat">
                  <span className="hud-icon">⚡</span>
                  <span className="hud-val">{xp} XP</span>
                </div>
                <div className="hud-stat">
                  <span className="hud-icon">🔥</span>
                  <span className="hud-val">{streak}x</span>
                  {streak >= 3 && <span className="streak-fire">STREAK!</span>}
                </div>
              </div>
            </div>
          )}

          {/* Progress bar */}
          <div className="quiz-progress-bar-wrap">
            <div className="quiz-meta-row">
              <span className="quiz-progress-text">Question {current + 1} of {quiz.length}</span>
              <span className="quiz-answered-text">{Object.keys(answers).length}/{quiz.length} answered</span>
            </div>
            <div className="quiz-progress-bar">
              <div className="quiz-progress-fill" style={{ width: `${((current + 1) / quiz.length) * 100}%` }} />
            </div>
          </div>

          {/* Question card */}
          {quiz.map((q, qi) => qi === current && (
            <div key={qi} className="glass-card question-card anim-fade-up">
              <div className="question-num">Question {qi + 1}</div>
              <h3 className="question-text">{q.question}</h3>

              <div className="options-grid">
                {q.options.map((opt) => {
                  const chosen    = answers[qi] === opt;
                  const isCorrect = submitted && opt === q.answer;
                  const isWrong   = submitted && chosen && opt !== q.answer;
                  const showCorrect = battleMode && answers[qi] && opt === q.answer;

                  return (
                    <button
                      key={opt}
                      id={`option-${qi}-${opt[0]}`}
                      className={`option-btn ${chosen ? 'chosen' : ''} ${isCorrect || showCorrect ? 'correct' : ''} ${isWrong ? 'wrong' : ''}`}
                      onClick={() => selectAnswer(qi, opt)}
                      disabled={submitted || (battleMode && !!answers[qi])}
                    >
                      <span className="option-letter">{opt[0]}</span>
                      <span className="option-text">{opt.slice(3)}</span>
                      {(isCorrect || showCorrect) && <span className="option-icon">✓</span>}
                      {isWrong && <span className="option-icon">✗</span>}
                    </button>
                  );
                })}
              </div>

              {/* Explanation */}
              {(submitted || (battleMode && answers[qi])) && (
                <div className={`explanation-box ${answers[qi] === q.answer ? 'correct' : 'wrong'}`}>
                  <strong>{answers[qi] === q.answer ? '✅ Correct!' : `❌ Incorrect. Correct answer: ${q.answer}`}</strong>
                  <p>{q.explanation}</p>
                </div>
              )}

              {/* Navigation */}
              <div className="question-nav">
                <button id="prev-question-btn" className="btn btn-ghost btn-sm" onClick={() => setCurrent((c) => Math.max(0, c - 1))} disabled={current === 0}>
                  ← Prev
                </button>

                {!submitted && current === quiz.length - 1 && !battleMode ? (
                  <button id="submit-quiz-btn" className="btn btn-primary" onClick={submitQuiz} disabled={Object.keys(answers).length === 0}>
                    Submit Quiz →
                  </button>
                ) : submitted || (battleMode && current === quiz.length - 1 && answers[current] !== undefined) ? (
                  !submitted && (
                    <button className="btn btn-primary" onClick={submitQuiz}>Finish Battle →</button>
                  )
                ) : (
                  <button id="next-question-btn" className="btn btn-secondary btn-sm" onClick={() => setCurrent((c) => Math.min(quiz.length - 1, c + 1))} disabled={current === quiz.length - 1}>
                    Next →
                  </button>
                )}
              </div>
            </div>
          ))}

          {/* Dot navigation */}
          <div className="quiz-dots">
            {quiz.map((q, i) => (
              <button
                key={i}
                id={`dot-${i}`}
                className={`quiz-dot ${i === current ? 'active' : ''} ${
                  submitted ? (answers[i] === q.answer ? 'dot-correct' : 'dot-wrong')
                  : answers[i] ? 'dot-answered' : ''
                }`}
                onClick={() => setCurrent(i)}
                title={`Question ${i + 1}`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
