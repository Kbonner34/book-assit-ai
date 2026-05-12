import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import {
  useListDevotionals,
  getListDevotionalsQueryKey,
  useGenerateDevotionals,
  useUpdateDevotional,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, Heart, Edit2, X, BookOpen, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";

export default function BookDevotionals() {
  const [, params] = useRoute("/books/:id/devotionals");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();

  const { data: devotionals, isLoading } = useListDevotionals(bookId, {
    query: { enabled: !!bookId, queryKey: getListDevotionalsQueryKey(bookId) },
  });

  const generate = useGenerateDevotionals();
  const updateDevotional = useUpdateDevotional();

  const [count, setCount] = useState("7");
  const [theme, setTheme] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editFields, setEditFields] = useState<{ title: string; teaching: string; prayer: string }>({
    title: "",
    teaching: "",
    prayer: "",
  });

  const handleGenerate = async () => {
    const num = parseInt(count);
    if (isNaN(num) || num < 1 || num > 52) {
      toast.error("Please enter a count between 1 and 52");
      return;
    }
    try {
      const result = await generate.mutateAsync({
        id: bookId,
        data: { count: num, theme: theme || undefined },
      });
      toast.success(`Generated ${result.length} devotionals`);
      queryClient.invalidateQueries({ queryKey: getListDevotionalsQueryKey(bookId) });
      setTheme("");
    } catch {
      toast.error("Failed to generate devotionals. Please try again.");
    }
  };

  const handleSaveEdit = async (id: number) => {
    try {
      await updateDevotional.mutateAsync({
        id,
        data: {
          title: editFields.title,
          teaching: editFields.teaching,
          prayer: editFields.prayer,
        },
      });
      toast.success("Devotional updated");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: getListDevotionalsQueryKey(bookId) });
    } catch {
      toast.error("Failed to update devotional");
    }
  };

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">

        {/* Generator */}
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg text-primary">Generate Weekly Devotionals</CardTitle>
            <p className="text-sm text-muted-foreground">
              Extract spiritual insights and lessons from your book into structured weekly devotions.
            </p>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-28">
                <Label className="text-sm font-medium mb-1 block">Count</Label>
                <Input
                  type="number"
                  min="1"
                  max="52"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                  className="text-center"
                />
              </div>
              <div className="flex-1 min-w-48">
                <Label className="text-sm font-medium mb-1 block">Theme <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input
                  placeholder="e.g., Hope in darkness, Healing"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                />
              </div>
              <Button onClick={handleGenerate} disabled={generate.isPending}>
                <Sparkles className="w-4 h-4 mr-2" />
                {generate.isPending ? "Generating..." : "Generate Devotionals"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Devotionals List */}
        {isLoading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
          </div>
        ) : !devotionals || devotionals.length === 0 ? (
          <div className="py-16 text-center border rounded-xl bg-card border-dashed">
            <Heart className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
            <h3 className="text-lg font-medium mb-1">No devotionals yet</h3>
            <p className="text-muted-foreground text-sm">
              Set a count, optionally add a theme, and click Generate.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{devotionals.length} devotionals generated</p>
            <Accordion type="single" collapsible className="w-full space-y-3">
              {devotionals.map((devo) => (
                <AccordionItem
                  key={devo.id}
                  value={`devo-${devo.id}`}
                  className="bg-card border rounded-xl px-6 shadow-sm"
                >
                  <AccordionTrigger className="hover:no-underline py-5">
                    <div className="flex items-center gap-3 text-left">
                      {devo.weekNumber && (
                        <Badge variant="outline" className="text-xs shrink-0">
                          Week {devo.weekNumber}
                        </Badge>
                      )}
                      <div>
                        <div className="font-serif text-lg font-semibold text-foreground leading-tight">
                          {devo.title}
                        </div>
                        {devo.scriptureRef && (
                          <div className="text-xs text-muted-foreground mt-0.5 font-normal">
                            {devo.scriptureRef.split("—")[0]?.trim()}
                          </div>
                        )}
                      </div>
                    </div>
                  </AccordionTrigger>

                  <AccordionContent className="pb-6">
                    {editingId === devo.id ? (
                      <div className="space-y-4 pt-2">
                        <div>
                          <Label className="text-sm font-medium mb-1 block">Title</Label>
                          <Input
                            value={editFields.title}
                            onChange={(e) => setEditFields((f) => ({ ...f, title: e.target.value }))}
                          />
                        </div>
                        <div>
                          <Label className="text-sm font-medium mb-1 block">Teaching</Label>
                          <Textarea
                            value={editFields.teaching}
                            onChange={(e) => setEditFields((f) => ({ ...f, teaching: e.target.value }))}
                            className="min-h-[120px]"
                          />
                        </div>
                        <div>
                          <Label className="text-sm font-medium mb-1 block">Prayer</Label>
                          <Textarea
                            value={editFields.prayer}
                            onChange={(e) => setEditFields((f) => ({ ...f, prayer: e.target.value }))}
                            className="min-h-[80px]"
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleSaveEdit(devo.id)}
                            disabled={updateDevotional.isPending}
                          >
                            Save Changes
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                            <X className="w-3 h-3 mr-1" />Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-5 text-sm text-muted-foreground">
                        {devo.scriptureRef && (
                          <div className="bg-primary/5 border-l-4 border-primary px-4 py-3 rounded-r-lg italic text-foreground">
                            {devo.scriptureRef}
                          </div>
                        )}
                        <div>
                          <h4 className="font-semibold text-foreground mb-2 flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-primary" />
                            Teaching
                          </h4>
                          <p className="whitespace-pre-wrap leading-relaxed">{devo.teaching}</p>
                        </div>
                        {devo.reflectionQuestions && (
                          <div>
                            <h4 className="font-semibold text-foreground mb-2 flex items-center gap-2">
                              <MessageSquare className="w-4 h-4 text-primary" />
                              Reflection Questions
                            </h4>
                            <p className="whitespace-pre-wrap leading-relaxed">{devo.reflectionQuestions}</p>
                          </div>
                        )}
                        {devo.prayer && (
                          <div className="bg-muted/50 p-4 rounded-lg">
                            <h4 className="font-semibold text-foreground mb-2">Prayer</h4>
                            <p className="italic leading-relaxed">{devo.prayer}</p>
                          </div>
                        )}
                        {devo.socialCaption && (
                          <div>
                            <h4 className="font-semibold text-foreground mb-2">Social Caption</h4>
                            <p className="text-xs bg-secondary/50 p-3 rounded">{devo.socialCaption}</p>
                          </div>
                        )}
                        <div className="pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingId(devo.id);
                              setEditFields({
                                title: devo.title,
                                teaching: devo.teaching,
                                prayer: devo.prayer ?? "",
                              });
                            }}
                          >
                            <Edit2 className="w-3 h-3 mr-1" />
                            Edit Devotional
                          </Button>
                        </div>
                      </div>
                    )}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        )}
      </div>
    </BookLayout>
  );
}
