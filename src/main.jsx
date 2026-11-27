import { Component, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { AppProvider, useApp } from "./state.jsx";
import { Layout } from "./components/Layout.jsx";
import { Button, ErrorState, Skeleton, ToastViewport } from "./components/ui.jsx";
import Overview from "./pages/Overview.jsx";
import Screen from "./pages/Screen.jsx";

const Landing = lazy(() => import("./pages/Landing.jsx"));
const Login = lazy(() => import("./pages/Login.jsx"));
const Candidates = lazy(() => import("./pages/Candidates.jsx"));
const Monitoring = lazy(() => import("./pages/Monitoring.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));

const ROUTES = {
  "/": Overview,
  "/screen": Screen,
  "/candidates": Candidates,
  "/monitoring": Monitoring,
  "/settings": Settings,
};

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("UI error", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center p-6">
          <div className="card max-w-md">
            <ErrorState title="Something went wrong on this page" message="Your workspace is saved. Reload to continue." onRetry={() => window.location.reload()} />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function NotFound() {
  return (
    <Layout title="Page not found">
      <div className="card p-10 text-center">
        <p className="text-sm text-ink-500">That page doesn't exist.</p>
        <Button className="mt-4" variant="primary" onClick={() => (window.location.hash = "/")}>Go to overview</Button>
      </div>
    </Layout>
  );
}

function PageFallback() {
  return (
    <Layout title="">
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    </Layout>
  );
}

function Router() {
  const { route, toasts, dismissToast } = useApp();
  const Page = ROUTES[route] || NotFound;
  return (
    <>
      <Suspense fallback={<PageFallback />}>
        <Page key={route} />
      </Suspense>
      <ToastViewport toasts={toasts} dismiss={dismissToast} />
    </>
  );
}

// "/" is the public landing page, "/login" the sign-in page; the workspace lives at "/app" (hash routes inside).
const path = window.location.pathname.replace(/\/+$/, "") || "/";
const blank = <div className="min-h-screen bg-ink-50 dark:bg-ink-950" />;

let tree;
if (path === "/") {
  tree = <Suspense fallback={blank}><Landing /></Suspense>;
} else if (path === "/login") {
  tree = <Suspense fallback={blank}><Login /></Suspense>;
} else {
  if (path !== "/app") window.history.replaceState(null, "", "/app" + window.location.hash);
  tree = (
    <AppProvider>
      <Router />
    </AppProvider>
  );
}

createRoot(document.getElementById("root")).render(<ErrorBoundary>{tree}</ErrorBoundary>);
