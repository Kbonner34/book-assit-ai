import { BookLayout } from "@/components/layout/book-layout";
import { useRoute, Link } from "wouter";
import {
  useGetContentCalendar,
  getGetContentCalendarQueryKey,
  useUpdateContent,
  getListContentQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar as CalendarIcon, CheckCircle2, Send, Edit2 } from "lucide-react";
import { format, parseISO, isToday, isFuture, isPast } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";

export default function BookCalendar() {
  const [, params] = useRoute("/books/:id/calendar");
  const bookId = parseInt(params?.id || "0", 10);
  const queryClient = useQueryClient();

  const { data: calendar, isLoading } = useGetContentCalendar(bookId, {
    query: { enabled: !!bookId, queryKey: getGetContentCalendarQueryKey(bookId) },
  });

  const updateContent = useUpdateContent();
  const [reschedulingId, setReschedulingId] = useState<number | null>(null);
  const [newDate, setNewDate] = useState("");

  const handleReschedule = async (id: number) => {
    if (!newDate) return;
    try {
      await updateContent.mutateAsync({ id, data: { calendarDate: newDate } });
      toast.success("Post rescheduled");
      setReschedulingId(null);
      setNewDate("");
      queryClient.invalidateQueries({ queryKey: getGetContentCalendarQueryKey(bookId) });
      queryClient.invalidateQueries({ queryKey: getListContentQueryKey(bookId) });
    } catch {
      toast.error("Failed to reschedule");
    }
  };

  const getDayStatus = (dateStr: string) => {
    try {
      const d = parseISO(dateStr);
      if (isToday(d)) return "today";
      if (isFuture(d)) return "future";
      return "past";
    } catch {
      return "future";
    }
  };

  return (
    <BookLayout bookId={bookId}>
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-serif font-bold text-foreground">Content Calendar</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Your scheduled content across all platforms. Generate content to populate the calendar.
            </p>
          </div>
          {calendar && calendar.length > 0 && (
            <Link href={`/books/${bookId}/content`}>
              <Button variant="outline" size="sm">+ Generate More</Button>
            </Link>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-6">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex gap-6">
                <Skeleton className="w-20 h-14 shrink-0" />
                <Skeleton className="flex-1 h-24" />
              </div>
            ))}
          </div>
        ) : !calendar || calendar.length === 0 ? (
          <div className="py-20 text-center border rounded-xl bg-card border-dashed">
            <CalendarIcon className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
            <h3 className="text-lg font-medium mb-2">Calendar is empty</h3>
            <p className="text-muted-foreground text-sm mb-6">
              Generate content for this book to populate the calendar.
            </p>
            <Link href={`/books/${bookId}/content`}>
              <Button>Go to Content Generator</Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {calendar.map((day) => {
              const status = getDayStatus(day.date);
              return (
                <div key={day.date} className="flex gap-4 md:gap-6">
                  {/* Date Column */}
                  <div
                    className={`w-20 shrink-0 pt-1 text-center rounded-lg p-2 self-start ${
                      status === "today"
                        ? "bg-primary text-primary-foreground"
                        : status === "past"
                        ? "bg-muted text-muted-foreground"
                        : "bg-card border text-foreground"
                    }`}
                  >
                    <div className="text-xs font-medium uppercase tracking-wide">
                      {format(parseISO(day.date), "MMM")}
                    </div>
                    <div className="text-2xl font-bold leading-none mt-0.5">
                      {format(parseISO(day.date), "d")}
                    </div>
                    <div className="text-xs mt-0.5 opacity-70">
                      {format(parseISO(day.date), "EEE")}
                    </div>
                  </div>

                  {/* Items Column */}
                  <div className="flex-1 space-y-3 border-l-2 border-border pl-4 md:pl-6 pb-4">
                    {day.items.map((item) => (
                      <Card
                        key={item.id}
                        className={`shadow-none ${
                          status === "past" ? "opacity-60" : ""
                        }`}
                      >
                        <CardContent className="p-3 md:p-4">
                          <div className="flex items-start gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                                <Badge variant="secondary" className="text-xs">{item.platform}</Badge>
                                <Badge variant="outline" className="text-xs capitalize">
                                  {item.contentType.replace(/_/g, " ")}
                                </Badge>
                                {item.isApproved && (
                                  <span className="flex items-center text-xs text-green-600 gap-0.5">
                                    <CheckCircle2 className="w-3 h-3" /> Approved
                                  </span>
                                )}
                                {item.isPublished && (
                                  <span className="flex items-center text-xs text-blue-600 gap-0.5">
                                    <Send className="w-3 h-3" /> Published
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-foreground line-clamp-2 leading-relaxed">
                                {item.content}
                              </p>
                            </div>

                            {/* Reschedule */}
                            <Popover
                              open={reschedulingId === item.id}
                              onOpenChange={(open) => {
                                if (open) {
                                  setReschedulingId(item.id);
                                  setNewDate(item.calendarDate ?? "");
                                } else {
                                  setReschedulingId(null);
                                }
                              }}
                            >
                              <PopoverTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Reschedule">
                                  <Edit2 className="w-3 h-3" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-64 p-4" align="end">
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium">Reschedule Post</Label>
                                  <Input
                                    type="date"
                                    value={newDate}
                                    onChange={(e) => setNewDate(e.target.value)}
                                  />
                                  <div className="flex gap-2">
                                    <Button
                                      size="sm"
                                      className="flex-1"
                                      onClick={() => handleReschedule(item.id)}
                                      disabled={updateContent.isPending}
                                    >
                                      Save
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setReschedulingId(null)}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                </div>
                              </PopoverContent>
                            </Popover>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BookLayout>
  );
}
