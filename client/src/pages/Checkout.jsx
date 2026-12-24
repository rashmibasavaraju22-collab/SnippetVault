import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useTitle } from '../hooks';
import { ErrorBox, Field, Loading } from '../components/ui';
import { moneyPlain } from '../utils';

const fmtCard = (v) => v.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
const fmtExpiry = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

export default function Checkout() {
  useTitle('Checkout');
  const { cart, loaded, refresh } = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', cardNumber: '', expiry: '', cvc: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const set = (k, fmt = (v) => v) => (e) => setF({ ...f, [k]: fmt(e.target.value) });
  const free = cart.totalCents === 0;

  // An empty cart sends you back to /cart, except right after a successful payment.
  // Wait for the cart to load first, or a page refresh would look like an empty cart.
  if (!loaded && !done) return <Loading />;
  if (!cart.items.length && !done) return <Navigate to="/cart" replace />;

  const pay = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await api.checkout(free ? null : f);
      setDone(true);
      toast('Payment complete. Your snippets are in your library.');
      nav(`/orders/${res.data.id}`, { replace: true });
      refresh();
    } catch (err) {
      setError(err);
      if (err.status === 409) refresh(); // the cart changed under us; show the new state
    } finally { setBusy(false); }
  };
  const fe = error?.fields || {};

  return (
    <div className="checkout">
      <h1>Checkout</h1>
      <div className="cart-grid">
        <form className="card form" onSubmit={pay} noValidate>
          {free ? (
            <p>Everything in your cart is free, so there is nothing to pay.</p>
          ) : (
            <>
              <h3>Payment details</h3>
              <p className="notice">This is a simulated payment. No real money moves and nothing is stored. Use <code>4242 4242 4242 4242</code> with any future expiry. The card <code>4000 0000 0000 0002</code> is declined, to show the failure case.</p>
              <Field label="Name on card" error={fe['payment.name']}><input value={f.name} onChange={set('name')} autoComplete="cc-name" placeholder="Ada Lovelace" /></Field>
              <Field label="Card number" error={fe['payment.cardNumber']}><input value={f.cardNumber} onChange={set('cardNumber', fmtCard)} inputMode="numeric" autoComplete="cc-number" placeholder="4242 4242 4242 4242" /></Field>
              <div className="row-2">
                <Field label="Expiry (MM/YY)" error={fe['payment.expiry']}><input value={f.expiry} onChange={set('expiry', fmtExpiry)} inputMode="numeric" autoComplete="cc-exp" placeholder="12/30" /></Field>
                <Field label="CVC" error={fe['payment.cvc']}><input value={f.cvc} onChange={set('cvc', (v) => v.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="cc-csc" placeholder="123" /></Field>
              </div>
            </>
          )}
          <ErrorBox error={error && !Object.keys(fe).length ? error : null} />
          {error?.status === 409 && <p className="small"><Link to="/cart" className="link">Review your cart</Link></p>}
          <button className="btn primary block" disabled={busy}>{busy ? 'Processing…' : free ? 'Get my snippets' : `Pay ${moneyPlain(cart.totalCents)}`}</button>
        </form>

        <aside className="card summary">
          <h3>Order summary</h3>
          {cart.items.map((i) => <div key={i.productId} className="row between small"><span>{i.title}</span><span>{moneyPlain(i.priceCents)}</span></div>)}
          <div className="row between total"><strong>Total</strong><strong>{moneyPlain(cart.totalCents)}</strong></div>
        </aside>
      </div>
    </div>
  );
}

