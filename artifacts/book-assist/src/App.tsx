import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from "@clerk/react";
import { shadcn } from "@clerk/themes";
import { useEffect, useRef } from "react";
import { publishableKeyFromHost } from "@clerk/shared/keys";

import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Dashboard from "@/pages/dashboard";
import BooksList from "@/pages/books/index";
import NewBook from "@/pages/books/new";
import SettingsPage from "@/pages/settings";

// Book Detail Routes
import BookOverview from "@/pages/books/[id]/index";
import BookManuscript from "@/pages/books/[id]/manuscript";
import BookContent from "@/pages/books/[id]/content";
import BookDevotionals from "@/pages/books/[id]/devotionals";
import BookOptimization from "@/pages/books/[id]/optimization";
import BookCalendar from "@/pages/books/[id]/calendar";
import BookBlog from "@/pages/books/[id]/blog";

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "hsl(221 83% 40%)",
    colorBackground: "hsl(40 33% 98%)",
    colorInput: "hsl(0 0% 100%)",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white rounded-2xl w-[440px] max-w-full overflow-hidden border border-border shadow-lg",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/dashboard" />
      </Show>
      <Show when="signed-out">
        <Home />
      </Show>
    </>
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  return (
    <>
      <Show when="signed-in">
        <Component />
      </Show>
      <Show when="signed-out">
        <Redirect to="/" />
      </Show>
    </>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener]);

  return null;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={HomeRedirect} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      
      {/* Protected Routes */}
      <Route path="/dashboard" component={() => <ProtectedRoute component={Dashboard} />} />
      <Route path="/books" component={() => <ProtectedRoute component={BooksList} />} />
      <Route path="/books/new" component={() => <ProtectedRoute component={NewBook} />} />
      
      {/* Book Detail Nested Routes */}
      <Route path="/books/:id" component={() => <ProtectedRoute component={BookOverview} />} />
      <Route path="/books/:id/manuscript" component={() => <ProtectedRoute component={BookManuscript} />} />
      <Route path="/books/:id/content" component={() => <ProtectedRoute component={BookContent} />} />
      <Route path="/books/:id/devotionals" component={() => <ProtectedRoute component={BookDevotionals} />} />
      <Route path="/books/:id/optimization" component={() => <ProtectedRoute component={BookOptimization} />} />
      <Route path="/books/:id/calendar" component={() => <ProtectedRoute component={BookCalendar} />} />
      <Route path="/books/:id/blog" component={() => <ProtectedRoute component={BookBlog} />} />

      <Route path="/settings" component={() => <ProtectedRoute component={SettingsPage} />} />

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [, setLocation] = useLocation();
  if (!clerkPubKey) {
    return <div className="p-8 text-red-500">Missing Clerk Publishable Key</div>;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ClerkProvider
        publishableKey={clerkPubKey}
        proxyUrl={clerkProxyUrl}
        appearance={clerkAppearance}
        signInUrl={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
        routerPush={(to) => setLocation(stripBase(to))}
        routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
      >
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <WouterRouter base={basePath}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </ClerkProvider>
    </QueryClientProvider>
  );
}

export default App;
