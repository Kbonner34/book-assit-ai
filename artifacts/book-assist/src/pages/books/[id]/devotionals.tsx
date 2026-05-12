import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import { useListDevotionals, getListDevotionalsQueryKey, useGenerateDevotionals } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, Heart } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const genSchema = z.object({
  count: z.coerce.number().min(1).max(52),
  theme: z.string().optional(),
});

export default function BookDevotionals() {
  const [, params] = useRoute("/books/:id/devotionals");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();
  
  const { data: devotionals, isLoading } = useListDevotionals(bookId, {
    query: { enabled: !!bookId, queryKey: getListDevotionalsQueryKey(bookId) }
  });

  const generate = useGenerateDevotionals();

  const form = useForm<z.infer<typeof genSchema>>({
    resolver: zodResolver(genSchema),
    defaultValues: {
      count: 7,
      theme: "",
    }
  });

  const onSubmit = async (values: z.infer<typeof genSchema>) => {
    try {
      await generate.mutateAsync({
        id: bookId,
        data: values
      });
      toast.success("Devotionals generated");
      queryClient.invalidateQueries({ queryKey: getListDevotionalsQueryKey(bookId) });
    } catch(err) {
      toast.error("Failed to generate devotionals");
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
                  <h3 className="font-medium text-lg text-primary mb-1">Generate Devotionals</h3>
                  <p className="text-sm text-muted-foreground">Extract spiritual insights and lessons from your book into structured devotions.</p>
                </div>
                <FormField
                  control={form.control}
                  name="count"
                  render={({ field }) => (
                    <FormItem className="w-24">
                      <FormLabel>Count</FormLabel>
                      <FormControl>
                        <Input type="number" min="1" max="52" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="theme"
                  render={({ field }) => (
                    <FormItem className="w-64">
                      <FormLabel>Theme (Optional)</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Hope in darkness" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <Button type="submit" disabled={generate.isPending}>
                  <Sparkles className="w-4 h-4 mr-2" />
                  {generate.isPending ? "Generating..." : "Generate"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        {isLoading ? (
           <div className="space-y-4">
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
           </div>
        ) : devotionals?.length === 0 ? (
           <div className="py-16 text-center border rounded-xl bg-card border-dashed">
              <Heart className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-50" />
              <h3 className="text-lg font-medium">No devotionals yet</h3>
              <p className="text-muted-foreground">Generate some devotionals above to see them here.</p>
           </div>
        ) : (
          <Accordion type="single" collapsible className="w-full space-y-4">
            {devotionals?.map((devo) => (
              <AccordionItem key={devo.id} value={`item-${devo.id}`} className="bg-card border rounded-lg px-6">
                <AccordionTrigger className="hover:no-underline py-6">
                   <div className="flex flex-col items-start text-left">
                     <span className="font-serif text-xl text-foreground font-bold">{devo.title}</span>
                     <span className="text-sm text-muted-foreground mt-1">{devo.scriptureRef}</span>
                   </div>
                </AccordionTrigger>
                <AccordionContent className="text-base text-muted-foreground leading-relaxed space-y-6 pb-6">
                   <div>
                     <h4 className="font-bold text-foreground mb-2">Teaching</h4>
                     <p className="whitespace-pre-wrap">{devo.teaching}</p>
                   </div>
                   {devo.reflectionQuestions && (
                     <div>
                       <h4 className="font-bold text-foreground mb-2">Reflection</h4>
                       <p className="whitespace-pre-wrap">{devo.reflectionQuestions}</p>
                     </div>
                   )}
                   {devo.prayer && (
                     <div className="bg-primary/5 p-4 rounded-lg italic text-foreground">
                       "{devo.prayer}"
                     </div>
                   )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
        
      </div>
    </BookLayout>
  );
}
