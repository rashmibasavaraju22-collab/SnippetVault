// OpenAPI 3 description of the SnippetVault API. Served as Swagger UI at /api/docs.
const ref = (n) => ({ $ref: `#/components/schemas/${n}` });
const json = (schema, description = 'OK') => ({ description, content: { 'application/json': { schema } } });
const body = (schema, example) => ({ required: true, content: { 'application/json': { schema, ...(example ? { example } : {}) } } });
const list = (item) => ({ type: 'object', properties: { data: { type: 'array', items: item }, meta: ref('PageMeta') } });
const one = (item) => ({ type: 'object', properties: { data: item } });
const pathId = (name = 'id') => ({ name, in: 'path', required: true, schema: { type: 'integer' } });
const q = (name, schema, description) => ({ name, in: 'query', schema, description });
const pageParams = [q('page', { type: 'integer', default: 1 }), q('limit', { type: 'integer', default: 12, maximum: 50 })];
const err = (description) => ({ description, content: { 'application/json': { schema: ref('Error') } } });
const secured = [{ bearerAuth: [] }];

function op(tag, summary, { auth, params, requestBody, ok, status = '200', errors = [], description } = {}) {
  const responses = { [status]: ok || { description: 'Done' } };
  const codes = { 400: 'Bad request', 401: 'Not signed in', 402: 'Payment declined', 403: 'Not allowed', 404: 'Not found', 409: 'Conflict', 422: 'Validation failed' };
  for (const c of errors) responses[c] = err(codes[c]);
  return { tags: [tag], summary, ...(description ? { description } : {}), ...(auth ? { security: secured } : {}), ...(params ? { parameters: params } : {}), ...(requestBody ? { requestBody } : {}), responses };
}

const authBody = (extra = {}) => ({ type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8 }, ...extra } });
const productBody = { type: 'object', required: ['title', 'description', 'language', 'categoryId', 'priceCents', 'code'], properties: {
  title: { type: 'string', minLength: 3, maxLength: 120 }, description: { type: 'string', minLength: 10, maxLength: 2000 },
  language: { type: 'string', example: 'javascript' }, categoryId: { type: 'integer' }, priceCents: { type: 'integer', minimum: 0, maximum: 50000 },
  code: { type: 'string' }, tags: { type: 'array', items: { type: 'string' }, maxItems: 8 }, status: { type: 'string', enum: ['draft', 'published'] } } };
const reviewBody = { type: 'object', required: ['rating'], properties: { rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string', maxLength: 1000 } } };
const noContent = { description: 'Deleted' };

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'SnippetVault API',
    version: '2.0.0',
    description: 'REST API for SnippetVault, a marketplace where developers buy and sell code snippets.\n\n' +
      '**Try it:** register or log in, copy the `token`, click **Authorize** and paste it. Demo logins after seeding: `buyer@snippetvault.test`, `seller@snippetvault.test`, `admin@snippetvault.test`, password `Password123`.\n\n' +
      'Lists return `{ data, meta }`. Errors return `{ error: { code, message, details? } }`. Money is in integer cents. The mock payment declines card `4000 0000 0000 0002`.',
  },
  servers: [{ url: '/api/v1' }],
  tags: ['Auth', 'Catalogue', 'Selling', 'Cart and checkout', 'Orders and library', 'Reviews', 'Admin', 'Platform'].map((name) => ({ name })),
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'object', properties: { code: { type: 'string', example: 'VALIDATION_ERROR' }, message: { type: 'string' }, details: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } } } } } },
      PageMeta: { type: 'object', properties: { page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, pages: { type: 'integer' } } },
      User: { type: 'object', properties: { id: { type: 'integer' }, username: { type: 'string' }, email: { type: 'string' }, role: { type: 'string', enum: ['user', 'admin'] }, status: { type: 'string', enum: ['active', 'suspended'] }, createdAt: { type: 'string' } } },
      Product: { type: 'object', properties: {
        id: { type: 'integer' }, title: { type: 'string' }, preview: { type: 'string', description: 'First 8 lines only' }, language: { type: 'string' },
        category: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, slug: { type: 'string' } } },
        priceCents: { type: 'integer' }, ratingAvg: { type: 'number' }, ratingCount: { type: 'integer' }, salesCount: { type: 'integer' },
        seller: { type: 'object', properties: { id: { type: 'integer' }, username: { type: 'string' } } }, tags: { type: 'array', items: { type: 'string' } },
        status: { type: 'string', enum: ['draft', 'published', 'removed'] }, createdAt: { type: 'string' } } },
      ProductDetail: { allOf: [ref('Product'), { type: 'object', properties: { description: { type: 'string' }, downloads: { type: 'integer' }, updatedAt: { type: 'string' }, owned: { type: 'boolean' }, isSeller: { type: 'boolean' }, code: { type: 'string', description: 'Only for the seller or an admin' } } }] },
      CartItem: { type: 'object', properties: { productId: { type: 'integer' }, title: { type: 'string' }, language: { type: 'string' }, priceCents: { type: 'integer' }, seller: { type: 'object' }, issue: { type: 'string', nullable: true, enum: ['unavailable', 'own', 'owned'] } } },
      Cart: { type: 'object', properties: { items: { type: 'array', items: ref('CartItem') }, totalCents: { type: 'integer' }, issues: { type: 'array', items: { type: 'object' } } } },
      Order: { type: 'object', properties: { id: { type: 'integer' }, totalCents: { type: 'integer' }, status: { type: 'string' }, paymentRef: { type: 'string' }, createdAt: { type: 'string' }, items: { type: 'array', items: { type: 'object', properties: { productId: { type: 'integer' }, title: { type: 'string' }, priceCents: { type: 'integer' } } } } } },
      Review: { type: 'object', properties: { id: { type: 'integer' }, productId: { type: 'integer' }, rating: { type: 'integer' }, comment: { type: 'string' }, createdAt: { type: 'string' }, user: { type: 'object', properties: { id: { type: 'integer' }, username: { type: 'string' } } } } },
    },
  },
  paths: {
    '/auth/register': { post: op('Auth', 'Create an account', { requestBody: body(authBody({ username: { type: 'string', example: 'ada_dev' } }), { username: 'ada_dev', email: 'ada@example.com', password: 'Password123' }), status: '201', ok: json(one({ type: 'object', properties: { user: ref('User'), token: { type: 'string' } } }), 'Created'), errors: [409, 422] }) },
    '/auth/login': { post: op('Auth', 'Log in', { description: 'Rate limited: 10 failed attempts per 15 minutes per IP.', requestBody: body(authBody(), { email: 'buyer@snippetvault.test', password: 'Password123' }), ok: json(one({ type: 'object', properties: { user: ref('User'), token: { type: 'string' } } })), errors: [401, 403, 422] }) },
    '/auth/me': {
      get: op('Auth', 'Current user', { auth: true, ok: json(one(ref('User'))), errors: [401] }),
      patch: op('Auth', 'Update profile or password', { auth: true, requestBody: body({ type: 'object', properties: { username: { type: 'string' }, email: { type: 'string' }, password: { type: 'string' }, currentPassword: { type: 'string' } } }), ok: json(one(ref('User'))), errors: [401, 409, 422] }),
    },
    '/categories': { get: op('Catalogue', 'List categories with product counts', { ok: json({ type: 'object', properties: { data: { type: 'array', items: { type: 'object' } } } }) }) },
    '/products': {
      get: op('Catalogue', 'Search and filter products', {
        description: 'Published products only. The full code is never included, only a short `preview`.',
        params: [q('q', { type: 'string' }, 'Searches title, description and tags'), q('category', { type: 'string' }, 'Category slug'), q('language', { type: 'string' }), q('tag', { type: 'string' }), q('seller', { type: 'string' }, 'Seller username'),
          q('minPrice', { type: 'integer' }, 'Cents'), q('maxPrice', { type: 'integer' }, 'Cents'), q('minRating', { type: 'number' }), q('free', { type: 'string', enum: ['true', 'false'] }),
          q('sort', { type: 'string', enum: ['newest', 'price_asc', 'price_desc', 'rating', 'popular'], default: 'newest' }), ...pageParams],
        ok: json(list(ref('Product'))), errors: [422] }),
      post: op('Selling', 'Create a product', { auth: true, requestBody: body(productBody), status: '201', ok: json(one(ref('ProductDetail')), 'Created'), errors: [401, 422] }),
    },
    '/products/{id}': {
      get: op('Catalogue', 'Product detail (preview only unless you own it)', { params: [pathId()], ok: json(one(ref('ProductDetail'))), errors: [404] }),
      put: op('Selling', 'Update your product', { auth: true, params: [pathId()], requestBody: body({ ...productBody, required: [] }), ok: json(one(ref('ProductDetail'))), errors: [401, 403, 404, 422] }),
      delete: op('Selling', 'Delete your product', { auth: true, description: 'Products that have been sold are soft-deleted (status "removed") so order history keeps working.', params: [pathId()], status: '204', ok: noContent, errors: [401, 404] }),
    },
    '/products/{id}/code': { get: op('Catalogue', 'Full code (seller, admin or buyer only)', { auth: true, params: [pathId()], ok: json(one({ type: 'object', properties: { id: { type: 'integer' }, title: { type: 'string' }, language: { type: 'string' }, code: { type: 'string' } } })), errors: [401, 403, 404] }) },
    '/products/{id}/download': { get: op('Catalogue', 'Download the code as a file', { auth: true, params: [pathId()], ok: { description: 'Plain text attachment', content: { 'text/plain': { schema: { type: 'string' } } } }, errors: [401, 403, 404] }) },
    '/products/{id}/reviews': {
      get: op('Reviews', 'List reviews with rating summary', { params: [pathId(), ...pageParams], ok: json({ type: 'object', properties: { data: { type: 'array', items: ref('Review') }, summary: { type: 'object' }, meta: ref('PageMeta') } }), errors: [404] }),
      post: op('Reviews', 'Review a product you bought', { auth: true, params: [pathId()], requestBody: body(reviewBody, { rating: 5, comment: 'Saved me an hour.' }), status: '201', ok: json(one(ref('Review')), 'Created'), errors: [401, 403, 404, 409, 422] }),
    },
    '/reviews/{id}': {
      put: op('Reviews', 'Edit your review', { auth: true, params: [pathId()], requestBody: body(reviewBody), ok: json(one(ref('Review'))), errors: [401, 404, 422] }),
      delete: op('Reviews', 'Delete a review (yours, or any as admin)', { auth: true, params: [pathId()], status: '204', ok: noContent, errors: [401, 404] }),
    },
    '/seller/products': { get: op('Selling', 'Your listings, all statuses', { auth: true, params: [q('status', { type: 'string', enum: ['draft', 'published', 'removed'] }), ...pageParams], ok: json(list(ref('ProductDetail'))), errors: [401] }) },
    '/seller/stats': { get: op('Selling', 'Sales and earnings summary', { auth: true, ok: json({ type: 'object', properties: { data: { type: 'object' } } }), errors: [401] }) },
    '/cart': {
      get: op('Cart and checkout', 'Your cart', { auth: true, ok: json(one(ref('Cart'))), errors: [401] }),
      delete: op('Cart and checkout', 'Empty the cart', { auth: true, status: '204', ok: noContent, errors: [401] }),
    },
    '/cart/items': { post: op('Cart and checkout', 'Add a product to the cart', { auth: true, requestBody: body({ type: 'object', required: ['productId'], properties: { productId: { type: 'integer' } } }, { productId: 1 }), status: '201', ok: json(one(ref('Cart')), 'Added'), errors: [401, 403, 404, 409] }) },
    '/cart/items/{productId}': { delete: op('Cart and checkout', 'Remove one item', { auth: true, params: [pathId('productId')], status: '204', ok: noContent, errors: [401, 404] }) },
    '/checkout': { post: op('Cart and checkout', 'Pay for the cart (mock payment)', {
      auth: true, description: 'Runs in one database transaction. Free carts need no payment object. Card 4000 0000 0000 0002 is declined.',
      requestBody: body({ type: 'object', properties: { payment: { type: 'object', required: ['cardNumber', 'expiry', 'cvc', 'name'], properties: { cardNumber: { type: 'string' }, expiry: { type: 'string', example: '12/30' }, cvc: { type: 'string' }, name: { type: 'string' } } } } }, { payment: { cardNumber: '4242 4242 4242 4242', expiry: '12/30', cvc: '123', name: 'Ada Lovelace' } }),
      status: '201', ok: json(one(ref('Order')), 'Order created'), errors: [400, 401, 402, 409, 422] }) },
    '/orders': { get: op('Orders and library', 'Your orders', { auth: true, params: pageParams, ok: json(list(ref('Order'))), errors: [401] }) },
    '/orders/{id}': { get: op('Orders and library', 'One of your orders', { auth: true, params: [pathId()], ok: json(one(ref('Order'))), errors: [401, 404] }) },
    '/me/library': { get: op('Orders and library', 'Snippets you own', { auth: true, params: [q('q', { type: 'string' }), ...pageParams], ok: json({ type: 'object', properties: { data: { type: 'array', items: { type: 'object' } }, meta: ref('PageMeta') } }), errors: [401] }) },
    '/admin/stats': { get: op('Admin', 'Platform statistics', { auth: true, ok: json({ type: 'object', properties: { data: { type: 'object' } } }), errors: [401, 403] }) },
    '/admin/users': { get: op('Admin', 'List users', { auth: true, params: [q('q', { type: 'string' }), q('status', { type: 'string', enum: ['active', 'suspended'] }), ...pageParams], ok: json(list(ref('User'))), errors: [401, 403] }) },
    '/admin/users/{id}': { patch: op('Admin', 'Change a user role or status', { auth: true, params: [pathId()], requestBody: body({ type: 'object', properties: { role: { type: 'string', enum: ['user', 'admin'] }, status: { type: 'string', enum: ['active', 'suspended'] } } }), ok: json(one(ref('User'))), errors: [401, 403, 404, 409, 422] }) },
    '/admin/products': { get: op('Admin', 'List all products', { auth: true, params: [q('status', { type: 'string' }), q('q', { type: 'string' }), ...pageParams], ok: json(list(ref('ProductDetail'))), errors: [401, 403] }) },
    '/admin/products/{id}': { patch: op('Admin', 'Remove or restore a product', { auth: true, params: [pathId()], requestBody: body({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['published', 'removed'] } } }), ok: json(one(ref('ProductDetail'))), errors: [401, 403, 404, 422] }) },
    '/health': { get: op('Platform', 'Health check', { ok: json({ type: 'object', properties: { status: { type: 'string' }, uptime: { type: 'integer' }, db: { type: 'string' } } }) }) },
  },
};
