import hljs from 'highlight.js/lib/common';

export const LANGUAGES = [
  'javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'csharp', 'go', 'rust', 'php', 'ruby',
  'swift', 'kotlin', 'sql', 'bash', 'html', 'css', 'json', 'yaml', 'markdown', 'text',
];
export const LANG_LABEL = {
  javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', java: 'Java', c: 'C', cpp: 'C++', csharp: 'C#',
  go: 'Go', rust: 'Rust', php: 'PHP', ruby: 'Ruby', swift: 'Swift', kotlin: 'Kotlin', sql: 'SQL', bash: 'Shell / Docker',
  html: 'HTML', css: 'CSS', json: 'JSON', yaml: 'YAML', markdown: 'Markdown', text: 'Plain text',
};
const EXT = {
  javascript: 'js', typescript: 'ts', python: 'py', java: 'java', c: 'c', cpp: 'cpp', csharp: 'cs', go: 'go', rust: 'rs', php: 'php',
  ruby: 'rb', swift: 'swift', kotlin: 'kt', sql: 'sql', bash: 'sh', html: 'html', css: 'css', json: 'json', yaml: 'yml', markdown: 'md', text: 'txt',
};
// The name a snippet would have as a file, e.g. "Python retry decorator" -> python-retry-decorator.py
export const fileName = (title, language) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 34).replace(/-$/, '') || 'snippet'}.${EXT[language] || 'txt'}`;
const HLJS = { bash: 'bash', html: 'xml', text: 'plaintext' };

export const money = (cents) => (cents === 0 ? 'Free' : `$${(cents / 100).toFixed(2)}`);
export const moneyPlain = (cents) => `$${(cents / 100).toFixed(2)}`;

// SQLite gives 'YYYY-MM-DD HH:MM:SS' in UTC.
const toDate = (s) => new Date(s.includes('T') ? s : `${s.replace(' ', 'T')}Z`);
export const dateOnly = (s) => toDate(s).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export function highlight(code, language) {
  const lang = HLJS[language] || language;
  try {
    return hljs.highlight(code, { language: hljs.getLanguage(lang) ? lang : 'plaintext', ignoreIllegals: true }).value;
  } catch {
    return code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}

// Guess the language from pasted code, mapped back to our own language names.
const SUBSET = ['javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'csharp', 'go', 'rust', 'php', 'ruby', 'swift', 'kotlin', 'sql', 'bash', 'xml', 'css', 'json', 'yaml', 'markdown'];
export function detectLanguage(code) {
  if (code.trim().length < 12) return null;
  const r = hljs.highlightAuto(code, SUBSET);
  if (!r.language || r.relevance < 5) return null;
  return r.language === 'xml' ? 'html' : r.language;
}

export const pluralise = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
