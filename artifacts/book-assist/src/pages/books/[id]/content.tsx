import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import { 
  useListContent, 
  getListContentQueryKey, 
  useGenerateContent,
  useApproveContent,
  useMarkContentPublished,
  useDuplicateContent,
  useUpdateContent,
  useDeleteContent 
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, Check, FileText, Trash2, Copy, Send, CheckCircle2, Edit2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ContentGenerationRequestCalendarDays } from "@workspace/api-client-react";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";

const genSchema = z.object({
  calendarDays: z.coerce.number(),
});

export default function BookContent() {
  const [, params] = useRoute("/books/:id/content");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();
  
  const { data: content, isLoading } = useListContent(bookId, {
    query: { enabled: !!bookId, queryKey: getListContentQueryKey(bookId) }
  });

  const generate = useGenerateContent();
  const approve = useApproveContent();
  const publish = useMarkContentPublished();
  const duplicate = useDuplicateContent();
  const update = useUpdateContent();
  const remove = useDeleteContent();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");

  const form = useForm<z.infer<typeof genSchema>>({
    resolver: zodResolver(genSchema),
    defaultValues: {
      calendarDays: 30,
    }
  });

  const onSubmit = async (values: z.infer<typeof genSchema>) => {
    try {
      await generate.mutateAsync({
        id: bookId,
        data: {
          contentTypes: ["Post", "Thread", "Email"],
          platforms: ["Twitter", "Instagram", "Email"],
          calendarDays: values.calendarDays as ContentGenerationRequestCalendarDays
        }
      });
      toast.success("Content generation started");
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch(err) {
      toast.error("Failed to generate content");
    }
  };

  const handleAction = async (action: any, id: number, successMsg: string) => {
    try {
      await action.mutateAsync({ id });
      toast.success(successMsg);
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch(err) {
      toast.error("Action failed");
    }
  };

  const handleSaveEdit = async (id: number) => {
    try {
      await update.mutateAsync({ id, data: { content: editContent } });
      toast.success("Content updated");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch(err) {
      toast.error("Failed to update");
    }
  };

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">
        
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="py-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="flex items-end gap-6">
                <div className="flex-1">
                  <h3 className="font-medium text-lg text-primary mb-1">Generate Marketing Content</h3>
                  <p className="text-sm text-muted-foreground">Create a batch of social posts, emails, and threads based on your manuscript analysis.</p>
                </div>
                <FormField
                  control={form.control}
                  name="calendarDays"
                  render={({ field }) => (
                    <FormItem className="w-48">
                      <FormLabel>Calendar Length</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={String(field.value)}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select duration" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="7">7 Days</SelectItem>
                          <SelectItem value="14">14 Days</SelectItem>
                          <SelectItem value="30">30 Days</SelectItem>
                          <SelectItem value="90">90 Days</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <Button type="submit" disabled={generate.isPending}>
                  <Sparkles className="w-4 h-4 mr-2" />
                  {generate.isPending ? "Generating..." : "Generate Content"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {isLoading ? (
             [...Array(6)].map((_, i) => <Skeleton key={i} className="h-48 w-full" />)
          ) : content?.length === 0 ? (
             <div className="col-span-full py-16 text-center border rounded-xl bg-card border-dashed">
                <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-50" />
                <h3 className="text-lg font-medium">No content generated yet</h3>
                <p className="text-muted-foreground">Click the generate button above to get started.</p>
             </div>
          ) : (
            content?.map((item) => (
              <Card key={item.id} className="flex flex-col">
                <CardHeader className="pb-3 flex flex-row justify-between items-start">
                  <div>
                    <div className="text-xs font-medium px-2 py-1 bg-secondary text-secondary-foreground rounded inline-block mb-2">
                      {item.platform}
                    </div>
                    <CardTitle className="text-base">{item.contentType}</CardTitle>
                    {item.calendarDate && (
                      <CardDescription className="mt-1">Scheduled: {item.calendarDate}</CardDescription>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {item.isApproved && <CheckCircle2 className="w-5 h-5 text-green-500" />}
                    {item.isPublished && <Send className="w-5 h-5 text-blue-500" />}
                  </div>
                </CardHeader>
                <CardContent className="text-sm text-foreground whitespace-pre-wrap flex-1">
                  {editingId === item.id ? (
                    <div className="space-y-2">
                      <Textarea 
                        value={editContent} 
                        onChange={e => setEditContent(e.target.value)} 
                        className="min-h-[150px]"
                      />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => handleSaveEdit(item.id)} disabled={update.isPending}>Save</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="line-clamp-6">{item.content}</div>
                  )}
                  
                  {!editingId && (
                    <div className="flex flex-wrap gap-2 mt-4">
                      {item.hashtags?.split(' ').map(tag => (
                        <span key={tag} className="text-xs text-primary bg-primary/10 px-2 py-0.5 rounded">{tag}</span>
                      ))}
                    </div>
                  )}
                </CardContent>
                <CardFooter className="border-t pt-4 flex flex-wrap gap-2 justify-between">
                  <div className="flex gap-1">
                    {!item.isApproved && (
                      <Button variant="outline" size="icon" onClick={() => handleAction(approve, item.id, "Approved")} title="Approve">
                        <Check className="w-4 h-4" />
                      </Button>
                    )}
                    {!item.isPublished && item.isApproved && (
                      <Button variant="outline" size="icon" onClick={() => handleAction(publish, item.id, "Marked published")} title="Mark Published">
                        <Send className="w-4 h-4" />
                      </Button>
                    )}
                    <Button variant="outline" size="icon" onClick={() => { setEditingId(item.id); setEditContent(item.content); }} title="Edit">
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button variant="outline" size="icon" onClick={() => handleAction(duplicate, item.id, "Duplicated")} title="Duplicate">
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                  <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive hover:text-destructive-foreground" onClick={() => handleAction(remove, item.id, "Deleted")} title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </CardFooter>
              </Card>
            ))
          )}
        </div>
        
      </div>
    </BookLayout>
  );
}
