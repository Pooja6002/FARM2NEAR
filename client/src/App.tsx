import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotFoundPage, UnauthorizedPage } from './pages/StatusPages';
import { HomeShellPage } from './pages/HomeShellPage';
import {
  AboutPage,
  ContactPage,
  FarmerDirectoryPage,
  HomePage,
  HowItWorksPage,
  MarketplacePage,
  ProductDetailsPage,
} from './pages/public/PublicPages';
import {
  FarmerAddProductPage,
  FarmerDashboardPage,
  FarmerEarningsPage,
  FarmerInventoryPage,
  FarmerOrdersPage,
  FarmerProductsPage,
  NotificationsPage,
} from './pages/farmer/FarmerPages';
import {
  BuyerOrdersPage,
  CartPage,
  CheckoutPage,
  ConsumerDashboardPage,
  ConsumerProductDetailsPage,
  ConsumerShopPage,
  NegotiationsPage,
  WholesalerBulkMarketplacePage,
  WholesalerComparePage,
  WholesalerDashboardPage,
  WholesalerFarmersPage,
  WishlistPage,
} from './pages/buyer/BuyerPages';
import {
  AdminAnalyticsPage,
  AdminCategoriesPage,
  AdminDashboardPage,
  AdminDisputesPage,
  AdminOrdersPage,
  AdminProductsPage,
  AdminUsersPage,
  AdminVerificationsPage,
} from './pages/admin/AdminPages';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public (9 required pages + system diagnostics) */}
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/marketplace" element={<MarketplacePage />} />
        <Route path="/products/:id" element={<ProductDetailsPage />} />
        <Route path="/farmers" element={<FarmerDirectoryPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/system-status" element={<HomeShellPage />} />

        {/* Shared Authenticated */}
        <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />

        {/* Farmer (8 required pages) */}
        <Route path="/farmer/dashboard" element={<ProtectedRoute roles={['FARMER']}><FarmerDashboardPage /></ProtectedRoute>} />
        <Route path="/farmer/products" element={<ProtectedRoute roles={['FARMER']}><FarmerProductsPage /></ProtectedRoute>} />
        <Route path="/farmer/products/new" element={<ProtectedRoute roles={['FARMER']}><FarmerAddProductPage /></ProtectedRoute>} />
        <Route path="/farmer/inventory" element={<ProtectedRoute roles={['FARMER']}><FarmerInventoryPage /></ProtectedRoute>} />
        <Route path="/farmer/orders" element={<ProtectedRoute roles={['FARMER']}><FarmerOrdersPage /></ProtectedRoute>} />
        <Route path="/farmer/earnings" element={<ProtectedRoute roles={['FARMER']}><FarmerEarningsPage /></ProtectedRoute>} />
        <Route path="/farmer/profile" element={<ProtectedRoute roles={['FARMER']}><ProfilePage /></ProtectedRoute>} />
        <Route path="/farmer/notifications" element={<ProtectedRoute roles={['FARMER']}><NotificationsPage /></ProtectedRoute>} />

        {/* Wholesaler (8 required pages) */}
        <Route path="/wholesaler/dashboard" element={<ProtectedRoute roles={['WHOLESALER']}><WholesalerDashboardPage /></ProtectedRoute>} />
        <Route path="/wholesaler/farmers" element={<ProtectedRoute roles={['WHOLESALER']}><WholesalerFarmersPage /></ProtectedRoute>} />
        <Route path="/wholesaler/marketplace" element={<ProtectedRoute roles={['WHOLESALER']}><WholesalerBulkMarketplacePage /></ProtectedRoute>} />
        <Route path="/wholesaler/compare" element={<ProtectedRoute roles={['WHOLESALER']}><WholesalerComparePage /></ProtectedRoute>} />
        <Route path="/wholesaler/negotiations" element={<ProtectedRoute roles={['WHOLESALER']}><NegotiationsPage /></ProtectedRoute>} />
        <Route path="/wholesaler/orders" element={<ProtectedRoute roles={['WHOLESALER']}><BuyerOrdersPage title="My Bulk Orders" /></ProtectedRoute>} />
        <Route path="/wholesaler/history" element={<ProtectedRoute roles={['WHOLESALER']}><BuyerOrdersPage title="Purchase History" /></ProtectedRoute>} />
        <Route path="/wholesaler/profile" element={<ProtectedRoute roles={['WHOLESALER']}><ProfilePage /></ProtectedRoute>} />

        {/* Consumer (8 required pages) */}
        <Route path="/consumer/dashboard" element={<ProtectedRoute roles={['CONSUMER']}><ConsumerDashboardPage /></ProtectedRoute>} />
        <Route path="/consumer/shop" element={<ProtectedRoute roles={['CONSUMER']}><ConsumerShopPage /></ProtectedRoute>} />
        <Route path="/consumer/products/:id" element={<ProtectedRoute roles={['CONSUMER']}><ConsumerProductDetailsPage /></ProtectedRoute>} />
        <Route path="/consumer/cart" element={<ProtectedRoute roles={['CONSUMER']}><CartPage /></ProtectedRoute>} />
        <Route path="/consumer/checkout" element={<ProtectedRoute roles={['CONSUMER']}><CheckoutPage /></ProtectedRoute>} />
        <Route path="/consumer/orders" element={<ProtectedRoute roles={['CONSUMER']}><BuyerOrdersPage title="My Orders" /></ProtectedRoute>} />
        <Route path="/consumer/wishlist" element={<ProtectedRoute roles={['CONSUMER']}><WishlistPage /></ProtectedRoute>} />
        <Route path="/consumer/profile" element={<ProtectedRoute roles={['CONSUMER']}><ProfilePage /></ProtectedRoute>} />

        {/* Admin (7 required pages) */}
        <Route path="/admin/dashboard" element={<ProtectedRoute roles={['ADMIN']}><AdminDashboardPage /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute roles={['ADMIN']}><AdminUsersPage /></ProtectedRoute>} />
        <Route path="/admin/verifications" element={<ProtectedRoute roles={['ADMIN']}><AdminVerificationsPage /></ProtectedRoute>} />
        <Route path="/admin/categories" element={<ProtectedRoute roles={['ADMIN']}><AdminCategoriesPage /></ProtectedRoute>} />
        <Route path="/admin/products" element={<ProtectedRoute roles={['ADMIN']}><AdminProductsPage /></ProtectedRoute>} />
        <Route path="/admin/orders" element={<ProtectedRoute roles={['ADMIN']}><AdminOrdersPage /></ProtectedRoute>} />
        <Route path="/admin/disputes" element={<ProtectedRoute roles={['ADMIN']}><AdminDisputesPage /></ProtectedRoute>} />
        <Route path="/admin/analytics" element={<ProtectedRoute roles={['ADMIN']}><AdminAnalyticsPage /></ProtectedRoute>} />

        {/* Utility */}
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
