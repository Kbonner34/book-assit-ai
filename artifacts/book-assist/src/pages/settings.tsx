import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link, useRoute } from "wouter";
import { Settings, LogOut } from "lucide-react";
import { useClerk, useUser } from "@clerk/react";

export default function SettingsPage() {
  const { user } = useUser();
  const { signOut } = useClerk();

  return (
    <AppLayout>
      <div className="p-8 max-w-4xl mx-auto w-full space-y-8">
        <div>
          <h1 className="text-3xl font-serif font-bold text-foreground">Settings</h1>
          <p className="text-muted-foreground mt-1">Manage your account and preferences.</p>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
           <div className="md:col-span-2 space-y-8">
              <Card>
                <CardHeader>
                  <CardTitle>Profile</CardTitle>
                  <CardDescription>Your personal information</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-4">
                     {user?.imageUrl && <img src={user.imageUrl} className="w-16 h-16 rounded-full" />}
                     <div>
                        <div className="font-medium">{user?.fullName || "Author"}</div>
                        <div className="text-sm text-muted-foreground">{user?.primaryEmailAddress?.emailAddress}</div>
                     </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Subscription</CardTitle>
                  <CardDescription>Manage your plan</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                   <div className="p-4 rounded-lg border border-border bg-card">
                      <div className="flex items-center justify-between mb-2">
                        <div className="font-medium">Free Plan</div>
                        <div className="text-sm px-2 py-1 bg-secondary text-secondary-foreground rounded">Current</div>
                      </div>
                      <p className="text-sm text-muted-foreground mb-4">You are currently on the free tier. Upgrade for more features.</p>
                      <Button variant="outline" className="w-full">Upgrade Plan</Button>
                   </div>
                </CardContent>
              </Card>
           </div>
           
           <div className="space-y-8">
              <Card>
                 <CardHeader>
                    <CardTitle>Account Actions</CardTitle>
                 </CardHeader>
                 <CardContent>
                    <Button variant="destructive" className="w-full" onClick={() => signOut()}>
                       <LogOut className="w-4 h-4 mr-2" />
                       Sign Out
                    </Button>
                 </CardContent>
              </Card>
           </div>
        </div>
      </div>
    </AppLayout>
  );
}
