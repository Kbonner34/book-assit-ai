import { BookLayout } from "@/components/layout/book-layout";
import { useRoute } from "wouter";
import { useGetContentCalendar, getGetContentCalendarQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar as CalendarIcon } from "lucide-react";
import { format, parseISO } from "date-fns";

export default function BookCalendar() {
  const [, params] = useRoute("/books/:id/calendar");
  const bookId = parseInt(params?.id || "0", 10);
  
  const { data: calendar, isLoading } = useGetContentCalendar(bookId, {
    query: { enabled: !!bookId, queryKey: getGetContentCalendarQueryKey(bookId) }
  });

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">
        
        <div>
          <h2 className="text-2xl font-serif font-bold text-foreground">Content Calendar</h2>
          <p className="text-muted-foreground mt-1">Your upcoming content schedule across all platforms.</p>
        </div>

        {isLoading ? (
           <div className="space-y-6">
             <Skeleton className="h-32 w-full" />
             <Skeleton className="h-32 w-full" />
           </div>
        ) : !calendar || calendar.length === 0 ? (
           <Card className="py-16 text-center border-dashed">
              <CalendarIcon className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-50" />
              <CardTitle className="mb-2">Calendar Empty</CardTitle>
              <p className="text-muted-foreground">Generate some content to populate your calendar.</p>
           </Card>
        ) : (
          <div className="space-y-6">
            {calendar.map((day) => (
              <div key={day.date} className="flex gap-6">
                <div className="w-24 shrink-0 pt-1">
                  <div className="text-sm font-bold text-foreground">{format(parseISO(day.date), "MMM d")}</div>
                  <div className="text-xs text-muted-foreground">{format(parseISO(day.date), "EEEE")}</div>
                </div>
                <div className="flex-1 space-y-4 border-l-2 border-border pl-6 pb-6">
                  {day.items.map(item => (
                    <Card key={item.id}>
                      <CardContent className="p-4 flex gap-4">
                        <div className="shrink-0 w-16 text-xs font-medium px-2 py-1 bg-secondary text-secondary-foreground rounded text-center self-start">
                          {item.platform}
                        </div>
                        <div className="text-sm text-foreground line-clamp-3 flex-1">
                          {item.content}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  {day.items.length === 0 && (
                    <div className="text-sm text-muted-foreground italic py-2">No content scheduled</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        
      </div>
    </BookLayout>
  );
}
