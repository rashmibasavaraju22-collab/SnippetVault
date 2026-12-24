import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useTitle } from '../hooks';
import { EmptyState, Price } from '../components/ui';
import { LANG_LABEL, moneyPlain } from '../utils';

const ISSUE = {
  unavailable: 'No longer available',
  own: 'This is your own snippet',
  owned: 'You already own this',
};

export default function Cart() {
  useTitle('Cart');
  const { cart, remove } = useCart();
  const nav = useNavigate();
  const buyable = cart.items.filter((i) => !i.issue);

  if (!cart.items.length) {
    return <EmptyState title="Your cart is empty" action={<Link to="/browse" className="btn primary">Browse snippets</Link>}>Find a snippet you like and add it here.</EmptyState>;
  }
  return (
    <div className="cart">
      <h1>Your cart</h1>
      {cart.issues.length > 0 && <div className="error-box" role="alert">Some items can’t be bought. Remove them to continue.</div>}
      <div className="cart-grid">
        <ul className="cart-list">
          {cart.items.map((i) => (
            <li key={i.productId} className={`card cart-item ${i.issue ? 'bad' : ''}`}>
              <div>
                <Link to={`/product/${i.productId}`}><strong>{i.title}</strong></Link>
                <div className="muted small">{LANG_LABEL[i.language] || i.language} · by {i.seller.username}</div>
                {i.issue && <div className="issue">{ISSUE[i.issue]}</div>}
              </div>
              <div className="cart-right">
                <Price cents={i.priceCents} />
                <button className="btn sm" onClick={() => remove(i.productId)} aria-label={`Remove ${i.title}`}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
        <aside className="card summary">
          <h3>Order summary</h3>
          <div className="row between"><span>{buyable.length} {buyable.length === 1 ? 'snippet' : 'snippets'}</span><span>{moneyPlain(cart.totalCents)}</span></div>
          <div className="row between total"><strong>Total</strong><strong>{moneyPlain(cart.totalCents)}</strong></div>
          <button className="btn primary block" disabled={cart.issues.length > 0 || !buyable.length} onClick={() => nav('/checkout')}>Go to checkout</button>
          <p className="muted small">Digital goods: you get instant access. Payment is simulated.</p>
        </aside>
      </div>
    </div>
  );
}
