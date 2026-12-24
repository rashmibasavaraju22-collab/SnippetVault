const { invalid } = require('./errors');

// Turn zod's stock wording into something a person can act on. Messages a schema set itself are kept.
// `raw` is the value the client actually sent (undefined when the field was missing).
function friendly(issue, raw) {
  const stock = /^(Too small|Too big|Invalid input)/.test(issue.message);
  if (!stock) return issue.message;
  const n = issue.minimum ?? issue.maximum;
  if (issue.code === 'too_small' && issue.origin === 'string') return n <= 1 ? 'This field is required' : `Use at least ${n} characters`;
  if (issue.code === 'too_big' && issue.origin === 'string') return `Use at most ${n} characters`;
  if (issue.code === 'too_small') return `Must be at least ${n}`;
  if (issue.code === 'too_big') return `Must be at most ${n}`;
  if (issue.code === 'invalid_type' && ['number', 'int'].includes(issue.expected) && raw !== undefined) return 'Must be a whole number';
  if (issue.input === undefined && raw === undefined) return 'This field is required';
  return 'This value is not valid';
}

// validate({ body, query, params }) with zod schemas. Parsed values land on req.valid.
function validate(schemas) {
  return (req, res, next) => {
    const valid = {};
    const details = [];
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (result.success) valid[part] = result.data;
      else {
        for (const issue of result.error.issues) {
          details.push({ field: issue.path.join('.') || part, message: friendly(issue, issue.path.reduce((o, k) => o?.[k], req[part])) });
        }
      }
    }
    if (details.length) return next(invalid('Validation failed', details));
    req.valid = valid;
    next();
  };
}

module.exports = { validate };
