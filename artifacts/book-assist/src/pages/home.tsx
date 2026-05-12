import { Button } from "@/components/ui/button";
import { Link } from "wouter";

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      <header className="px-6 py-4 flex items-center justify-between border-b">
        <div className="text-xl font-serif font-bold text-primary">Book Assist AI</div>
        <div className="flex gap-4">
          <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-foreground mt-2">Log in</Link>
          <Link href="/sign-up" className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground shadow hover:bg-primary/90 h-9 px-4 py-2">
            Get Started
          </Link>
        </div>
      </header>

      <main>
        <section className="py-24 px-6 max-w-5xl mx-auto text-center space-y-8">
          <h1 className="text-5xl md:text-7xl font-serif font-bold tracking-tight text-foreground">
            Turn your book into months of content.
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            The AI-powered marketing, devotional content, and manuscript optimization platform designed for self-published authors.
          </p>
          <div className="flex justify-center gap-4 pt-4">
            <Link href="/sign-up" className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground shadow hover:bg-primary/90 h-11 px-8">
              Start Free Trial
            </Link>
            <Button variant="outline" size="lg">See How It Works</Button>
          </div>
        </section>
        
        {/* Further sections omitted for brief test output */}
      </main>
    </div>
  );
}
