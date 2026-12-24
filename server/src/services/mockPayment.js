const crypto = require('crypto');
const { AppError } = require('../middleware/errors');

// Pretend payment gateway. Nothing is stored; no real money moves.
// The test card 4000 0000 0000 0002 is always declined, everything else succeeds.
const DECLINED_CARD = '4000000000000002';

function charge({ cardNumber }, amountCents) {
  const digits = String(cardNumber).replace(/\D/g, '');
  if (digits === DECLINED_CARD) {
    throw new AppError(402, 'PAYMENT_DECLINED', 'Your card was declined. Try a different card.');
  }
  return { ok: true, amountCents, ref: `MOCK-${crypto.randomBytes(5).toString('hex').toUpperCase()}` };
}

// Gives the money back. With a real gateway this is the call that undoes a charge when the order cannot be saved.
function refund(ref) {
  return { ok: true, ref };
}

module.exports = { charge, refund, DECLINED_CARD };
