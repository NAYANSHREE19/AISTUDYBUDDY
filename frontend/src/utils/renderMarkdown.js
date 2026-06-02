/**
 * Shared markdown-to-HTML renderer used across all AI response pages.
 * Handles bold, italic, code, headings, bullet lists, and numbered lists.
 * Blank lines between list items are ignored so numbering stays continuous.
 */
export function renderMarkdown(text) {
  if (!text) return '';

  const lines = text.split('\n');
  const output = [];
  let listType = null; // null | 'ul' | 'ol'

  for (const line of lines) {
    const bulletMatch  = line.match(/^[-*]\s+(.+)$/);
    const numberedMatch = line.match(/^\d+\.\s+(.+)$/);

    if (bulletMatch) {
      // Close ol if switching from numbered list
      if (listType === 'ol') { output.push('</ol>'); listType = null; }
      if (!listType) { output.push('<ul>'); listType = 'ul'; }
      output.push(`<li>${bulletMatch[1]}</li>`);

    } else if (numberedMatch) {
      // Close ul if switching from bullet list
      if (listType === 'ul') { output.push('</ul>'); listType = null; }
      if (!listType) { output.push('<ol>'); listType = 'ol'; }
      output.push(`<li>${numberedMatch[1]}</li>`);

    } else if (line.trim() === '') {
      // Blank line — don't close an active list (the AI often puts blank lines
      // between list items, which would reset the counter back to 1).
      if (!listType) output.push(line);

    } else {
      // Normal line — close any open list first
      if (listType) { output.push(`</${listType}>`); listType = null; }
      output.push(line);
    }
  }

  // Close any unclosed list
  if (listType) output.push(`</${listType}>`);

  return output
    .join('\n')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\n\n+/g, '</p><p>')
    .replace(/\n/g, '<br/>');
}
