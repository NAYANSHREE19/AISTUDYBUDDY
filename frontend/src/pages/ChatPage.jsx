import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { aiChat } from '../utils/api';
import './ChatPage.css';

function renderMarkdown(text) {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br/>');
}

// ── Speech helpers ─────────────────────────────────────────────
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition || null;

function stripHtml(html) {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div.textContent || div.innerText || '';
}

export default function ChatPage() {
  const { pdfId }               = useParams();
  const navigate                = useNavigate();
  const [messages, setMessages] = useState([]);
  const [input, setInput]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  // Voice state
  const [isListening, setIsListening]   = useState(false);
  const [isSpeaking, setIsSpeaking]     = useState(false);
  const [autoRead, setAutoRead]         = useState(() => localStorage.getItem('autoRead') === 'true');
  const [voiceSupported]                = useState(!!SpeechRecognition);
  const [ttsSupported]                  = useState(!!window.speechSynthesis);
  const recognitionRef                  = useRef(null);
  const bottomRef                       = useRef();
  const inputRef                        = useRef();

  const pdfName = sessionStorage.getItem(`pdf-name-${pdfId}`) || 'Document';

  useEffect(() => {
    setMessages([{
      role: 'assistant',
      content: `👋 Hi! I've read your document **"${pdfName}"**. Ask me anything about it — I'll answer based on the content!`,
    }]);
  }, [pdfId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // ── TTS ──────────────────────────────────────────────────────
  const speak = useCallback((text) => {
    if (!ttsSupported || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(stripHtml(renderMarkdown(text)));
    utterance.rate = 0.95;
    utterance.pitch = 1;
    utterance.onstart  = () => setIsSpeaking(true);
    utterance.onend    = () => setIsSpeaking(false);
    utterance.onerror  = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, [ttsSupported]);

  const stopSpeaking = () => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  // ── STT ──────────────────────────────────────────────────────
  const startListening = () => {
    if (!voiceSupported || isListening) return;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart  = () => setIsListening(true);
    recognition.onend    = () => { setIsListening(false); recognitionRef.current = null; };
    recognition.onerror  = () => { setIsListening(false); recognitionRef.current = null; };
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setInput((prev) => prev ? `${prev} ${transcript}` : transcript);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  // ── Send message ─────────────────────────────────────────────
  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const userMsg = { role: 'user', content: text };
    const history = messages.filter((m) => m.role !== 'system').slice(-10);

    setMessages((m) => [...m, userMsg]);
    setInput('');
    setLoading(true);
    setError('');

    try {
      const res = await aiChat({
        pdfId,
        message: text,
        history: history.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', content: m.content })),
      });
      const reply = res.data.reply;
      setMessages((m) => [...m, { role: 'assistant', content: reply }]);
      if (autoRead) speak(reply);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to get response. Please try again.');
      setMessages((m) => m.slice(0, -1));
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const toggleAutoRead = () => {
    const next = !autoRead;
    setAutoRead(next);
    localStorage.setItem('autoRead', next);
  };

  const suggestedQuestions = [
    'Summarize the main points',
    'What are the key concepts?',
    'Give me 3 important takeaways',
    'Explain the most difficult part',
  ];

  return (
    <div className="chat-page">
      {/* Header bar */}
      <div className="chat-topbar">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/dashboard')} id="chat-back-btn">
          ← Back
        </button>
        <div className="chat-topbar-title">
          <span className="chat-pdf-icon">📄</span>
          <span className="chat-pdf-name">{pdfName}</span>
        </div>
        <div className="chat-topbar-right">
          {/* Auto-read toggle */}
          {ttsSupported && (
            <button
              id="auto-read-toggle"
              className={`voice-pill-btn ${autoRead ? 'active' : ''}`}
              onClick={toggleAutoRead}
              title="Auto-read AI replies aloud"
            >
              {autoRead ? '🔊' : '🔇'} Auto-Read
            </button>
          )}
          <span className="badge badge-green">● Live</span>
        </div>
      </div>

      {/* Messages */}
      <div className="chat-messages" id="chat-messages-container">
        {messages.length <= 1 && (
          <div className="chat-suggestions">
            <p className="suggestions-label">Try asking:</p>
            <div className="suggestions-grid">
              {suggestedQuestions.map((q) => (
                <button key={q} className="suggestion-chip" onClick={() => { setInput(q); inputRef.current?.focus(); }}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`message-row ${msg.role}`}>
            <div className={`message-avatar ${msg.role}`}>
              {msg.role === 'assistant' ? '🧠' : '👤'}
            </div>
            <div className={`message-bubble ${msg.role}`}>
              <div className="message-content" dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }} />
              {/* TTS speaker per message */}
              {msg.role === 'assistant' && ttsSupported && (
                <button
                  className="msg-speak-btn"
                  id={`speak-${i}`}
                  onClick={() => isSpeaking ? stopSpeaking() : speak(msg.content)}
                  title={isSpeaking ? 'Stop speaking' : 'Read aloud'}
                >
                  {isSpeaking ? '⏹' : '🔊'}
                </button>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="message-row assistant">
            <div className="message-avatar assistant">🧠</div>
            <div className="message-bubble assistant typing-bubble">
              <span /><span /><span />
            </div>
          </div>
        )}

        {error && <div className="alert alert-error" style={{ margin: '8px 16px' }}>⚠️ {error}</div>}
        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      <div className="chat-input-area">
        {/* Voice not supported notice */}
        {!voiceSupported && (
          <p className="voice-unsupported">🎙️ Voice input not supported in this browser. Use Chrome or Edge.</p>
        )}

        <div className="chat-input-box">
          {/* Mic button */}
          {voiceSupported && (
            <button
              id="mic-btn"
              className={`mic-btn ${isListening ? 'listening' : ''}`}
              onClick={isListening ? stopListening : startListening}
              disabled={loading}
              title={isListening ? 'Stop recording' : 'Speak your question'}
            >
              {isListening ? (
                <span className="mic-pulse">🎙️</span>
              ) : '🎤'}
            </button>
          )}

          <textarea
            ref={inputRef}
            id="chat-input"
            className="chat-textarea"
            placeholder={isListening ? '🎙️ Listening… speak now' : 'Ask anything about your document…'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
            rows={1}
            disabled={loading}
          />

          {/* Stop speaking button */}
          {isSpeaking && (
            <button id="stop-speaking-btn" className="stop-speak-btn" onClick={stopSpeaking} title="Stop speaking">
              ⏹
            </button>
          )}

          <button
            id="chat-send-btn"
            className="btn btn-primary chat-send-btn"
            onClick={sendMessage}
            disabled={loading || !input.trim()}
          >
            {loading ? <div className="spinner" /> : '➤'}
          </button>
        </div>
        <p className="chat-hint">Press Enter to send · Shift+Enter for new line · 🎤 Voice input · 🔊 Text-to-speech</p>
      </div>
    </div>
  );
}
