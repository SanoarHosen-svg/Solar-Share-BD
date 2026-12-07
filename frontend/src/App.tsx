import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/common/Navbar';
import { Footer } from './components/common/Footer';
import { RequireAuth } from './components/common/RequireAuth';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage';
import { SignupPage } from './pages/auth/SignupPage';

// Public Pages
import { LandingPage } from './pages/public/LandingPage';
import { SearchResultsPage } from './pages/public/SearchResultsPage';
import { SolarDetailsPage } from './pages/public/SolarDetailsPage';

// Customer Pages
import { SubscriptionCheckoutPage } from './pages/customer/SubscriptionCheckoutPage';
import { SubscriptionConfirmationPage } from './pages/customer/SubscriptionConfirmationPage';
import { CustomerDashboardPage } from './pages/customer/CustomerDashboardPage';
import { MySubscriptionsPage } from './pages/customer/MySubscriptionsPage';
import { FavoritesPage } from './pages/customer/FavoritesPage';
import { MessagesPage } from './pages/customer/MessagesPage';
import { NotificationsPage } from './pages/customer/NotificationsPage';

// Provider Pages
import { ProviderDashboardPage } from './pages/provider/ProviderDashboardPage';
import { ProviderListingsPage } from './pages/provider/ProviderListingsPage';
import { CreateListingPage } from './pages/provider/CreateListingPage';

// Admin Pages
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminListingsPage } from './pages/admin/AdminListingsPage';

// Shared Pages
import { ProfilePage } from './pages/shared/ProfilePage';
import { ProfileSettingsPage } from './pages/user/ProfileSettingsPage';

export const App: React.FC = () => {

  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <div className="flex flex-col min-h-screen">
            <Navbar />

            <main className="flex-grow">
              <Routes>
                {/* Auth Pages */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />

                {/* Public Pages */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/search" element={<SearchResultsPage />} />
                <Route path="/solar/:id" element={<SolarDetailsPage />} />

                {/* Customer Pages */}
                <Route path="/checkout/:id" element={<RequireAuth roles={['CUSTOMER', 'ADMIN']}><SubscriptionCheckoutPage /></RequireAuth>} />
                <Route path="/subscription/:id" element={<RequireAuth roles={['CUSTOMER', 'ADMIN']}><SubscriptionConfirmationPage /></RequireAuth>} />
                <Route path="/customer/dashboard" element={<RequireAuth roles={['CUSTOMER']}><CustomerDashboardPage /></RequireAuth>} />
                <Route path="/customer/subscriptions" element={<RequireAuth roles={['CUSTOMER']}><MySubscriptionsPage /></RequireAuth>} />
                <Route path="/customer/favorites" element={<RequireAuth roles={['CUSTOMER']}><FavoritesPage /></RequireAuth>} />
                <Route path="/customer/messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
                <Route path="/messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
                <Route path="/messages/:conversationId" element={<RequireAuth><MessagesPage /></RequireAuth>} />
                <Route path="/customer/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />

                {/* Provider Pages */}
                <Route path="/provider/dashboard" element={<RequireAuth roles={['PROVIDER']}><ProviderDashboardPage /></RequireAuth>} />
                <Route path="/provider/listings" element={<RequireAuth roles={['PROVIDER']}><ProviderListingsPage /></RequireAuth>} />
                <Route path="/provider/create" element={<RequireAuth roles={['PROVIDER']}><CreateListingPage /></RequireAuth>} />

                {/* Admin Pages */}
                <Route path="/admin/dashboard" element={<RequireAuth roles={['ADMIN']}><AdminDashboardPage /></RequireAuth>} />
                <Route path="/admin/users" element={<RequireAuth roles={['ADMIN']}><AdminUsersPage /></RequireAuth>} />
                <Route path="/admin/listings" element={<RequireAuth roles={['ADMIN']}><AdminListingsPage /></RequireAuth>} />

                {/* Shared Pages */}
                <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
                <Route path="/profile/settings" element={<RequireAuth><ProfileSettingsPage /></RequireAuth>} />

                {/* Catch-all redirect */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>

            <Footer />
          </div>

        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
