import { Routes, Route } from 'react-router-dom';
import { Layout, RequireAuth } from './components/Layout';
import Home from './pages/Home';
import Browse from './pages/Browse';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import { Orders, OrderDetail } from './pages/Orders';
import Library from './pages/Library';
import Sell from './pages/Sell';
import SellEdit from './pages/SellEdit';
import { Login, Register } from './pages/Auth';
import Profile from './pages/Profile';
import Admin from './pages/Admin';
import NotFound from './pages/NotFound';

export default function App() {
  const auth = (el, admin) => <RequireAuth admin={admin}>{el}</RequireAuth>;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="browse" element={<Browse />} />
        <Route path="product/:id" element={<ProductDetail />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="cart" element={auth(<Cart />)} />
        <Route path="checkout" element={auth(<Checkout />)} />
        <Route path="orders" element={auth(<Orders />)} />
        <Route path="orders/:id" element={auth(<OrderDetail />)} />
        <Route path="library" element={auth(<Library />)} />
        <Route path="library/:id" element={auth(<Library />)} />
        <Route path="sell" element={auth(<Sell />)} />
        <Route path="sell/new" element={auth(<SellEdit />)} />
        <Route path="sell/:id/edit" element={auth(<SellEdit />)} />
        <Route path="profile" element={auth(<Profile />)} />
        <Route path="admin" element={auth(<Admin />, true)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
