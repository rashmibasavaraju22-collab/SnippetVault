const LANGUAGES = [
  'javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'csharp', 'go', 'rust', 'php', 'ruby',
  'swift', 'kotlin', 'sql', 'bash', 'html', 'css', 'json', 'yaml', 'markdown', 'text',
];
const EXT = {
  javascript: 'js', typescript: 'ts', python: 'py', java: 'java', c: 'c', cpp: 'cpp', csharp: 'cs', go: 'go',
  rust: 'rs', php: 'php', ruby: 'rb', swift: 'swift', kotlin: 'kt', sql: 'sql', bash: 'sh', html: 'html',
  css: 'css', json: 'json', yaml: 'yml', markdown: 'md', text: 'txt',
};

// BR1: the public never sees more than the first 8 lines (max 600 characters).
const preview = (code) => code.split('\n').slice(0, 8).join('\n').slice(0, 600);

const PRODUCT_SELECT = `
  SELECT p.*, c.name AS category_name, c.slug AS category_slug, u.username AS seller_username,
    (SELECT group_concat(t.name, ',') FROM product_tags pt JOIN tags t ON t.id = pt.tag_id
      WHERE pt.product_id = p.id) AS tag_list
  FROM products p
  JOIN categories c ON c.id = p.category_id
  JOIN users u ON u.id = p.seller_id`;

const tagsOf = (row) => (row.tag_list ? row.tag_list.split(',').sort() : []);

function card(row) {
  return {
    id: row.id,
    title: row.title,
    preview: preview(row.code),
    language: row.language,
    category: { id: row.category_id, name: row.category_name, slug: row.category_slug },
    priceCents: row.price_cents,
    ratingAvg: Math.round(row.rating_avg * 10) / 10,
    ratingCount: row.rating_count,
    salesCount: row.sales_count,
    seller: { id: row.seller_id, username: row.seller_username },
    tags: tagsOf(row),
    status: row.status,
    createdAt: row.created_at,
  };
}

function detail(row, { includeCode = false } = {}) {
  return {
    ...card(row),
    description: row.description,
    downloads: row.downloads,
    updatedAt: row.updated_at,
    ...(includeCode ? { code: row.code } : {}),
  };
}

function setTags(db, productId, tags = []) {
  db.prepare('DELETE FROM product_tags WHERE product_id = ?').run(productId);
  for (const name of [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))]) {
    db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(name);
    const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(name);
    db.prepare('INSERT OR IGNORE INTO product_tags (product_id, tag_id) VALUES (?, ?)').run(productId, tag.id);
  }
}

const getProduct = (db, id) => db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(id);

const meta = (page, limit, total) => ({ page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });

const userOut = (u) => ({ id: u.id, username: u.username, email: u.email, role: u.role, status: u.status, createdAt: u.created_at });

module.exports = { LANGUAGES, EXT, preview, PRODUCT_SELECT, card, detail, setTags, getProduct, meta, userOut, tagsOf };
