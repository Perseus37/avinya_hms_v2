import React from "react";
import { ThemeProvider } from "../design-system/ThemeContext";
import { TenantBrandingProvider } from "../core/context/TenantBrandingContext";
import { AuthProvider, useAuth } from "../core/context/AuthContext";
import { PermissionsProvider } from "../core/context/PermissionsContext";
import { ActiveCareProvider } from "../contexts/ActiveCareContext";
import { AppBootstrapSkeleton } from "../design-system/primitives";
import { LoginScreen } from "../features/auth/LoginScreen";
import { AccessRestrictedView } from "../features/auth/AccessRestrictedView";
import { userHasGrantedAccess } from "./RouteRegistry";
import { AppShell } from "./AppShell";

export const RootRouter: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <AppBootstrapSkeleton />;
  }

  if (!isAuthenticated || !user) {
    return <LoginScreen />;
  }

  if (!userHasGrantedAccess(user)) {
    return <AccessRestrictedView />;
  }

  return <AppShell />;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <TenantBrandingProvider>
        <AuthProvider>
          <PermissionsProvider>
            <ActiveCareProvider>
              <RootRouter />
            </ActiveCareProvider>
          </PermissionsProvider>
        </AuthProvider>
      </TenantBrandingProvider>
    </ThemeProvider>
  );
};

export default App;
