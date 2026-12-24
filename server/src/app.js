const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const swaggerUi = require('swagger-ui-express');
const config = require('./config');
const { makeAuth } = require('./middleware/auth');
const { makeLimiters } = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/errors');
const openapi = require('./docs/openapi');

// createApp builds the Express app without starting it, so tests can run it against an in-memory database.
function createApp(db, { jwtSecret = 'test-secret', rateLimit = false, loginLimit, apiLimit, logger = false, corsOrigins = config.corsOrigins } = {}) {
  const app = express();
  const auth = makeAuth(db, jwtSecret);
  const limiters = makeLimiters({ enabled: rateLimit, loginLimit, apiLimit });
  const ctx = { db, auth, limiters };

  app.disable('x-powered-by');

  // Swagger UI needs inline scripts, so it is mounted before helmet's strict CSP.
  app.get('/api/openapi.json', (req, res) => res.json(openapi));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'SnippetVault API docs' }));

  app.use(helmet());
  app.use(cors({ origin: corsOrigins }));
  app.use(compression());
  if (logger) app.use(morgan(':method :url :status :response-time ms')); // no bodies, so no passwords in logs
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', limiters.api);

  const v1 = express.Router();
  v1.get('/health', (req, res) => {
    let dbState = 'ok';
    try { db.prepare('SELECT 1').get(); } catch { dbState = 'down'; }
    res.json({ status: 'ok', uptime: Math.round(process.uptime()), db: dbState });
  });
  v1.use('/auth', require('./routes/auth')(ctx));
  v1.use('/cart', require('./routes/cart')(ctx));
  v1.use('/seller', require('./routes/seller')(ctx));
  v1.use('/admin', require('./routes/admin')(ctx));
  v1.use(require('./routes/products')(ctx));
  v1.use(require('./routes/orders')(ctx));
  v1.use(require('./routes/reviews')(ctx));
  app.use('/api/v1', v1);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
