"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";

function notifySync(detail: { type: string; id?: string; matchId?: string }) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("scoreboard:notifications-changed", { detail }));
  }
}

function getInvitationMatchId(n: any): string | null {
  const data = n?.data || {};
  const type = data.type || "";
  const isInvitation =
    type.includes("umpire") &&
    (type.includes("invitation") || type.includes("assignment"));
  if (!isInvitation) return null;
  return data.match_id || data.matchId || null;
}

export function useNotifications() {
  const { user, supabase } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingInvitationMatchIds, setPendingInvitationMatchIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);

    if (data) {
      setNotifications(data);
      setUnreadCount(data.filter(n => !n.read_at).length);

      const invitationMatchIds = Array.from(
        new Set(data.map(getInvitationMatchId).filter((id): id is string => Boolean(id)))
      );
      if (invitationMatchIds.length > 0) {
        const { data: matchRows } = await supabase
          .from("matches")
          .select("id, umpire_id, umpire_invite_status")
          .in("id", invitationMatchIds);
        if (matchRows) {
          setPendingInvitationMatchIds(
            new Set(
              matchRows
                .filter((m: any) => m.umpire_id === userId && m.umpire_invite_status === "pending")
                .map((m: any) => m.id)
            )
          );
        }
      } else {
        setPendingInvitationMatchIds(new Set());
      }
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    if (user) fetchNotifications(user.id);
    else setLoading(false);
  }, [user, fetchNotifications]);

  // Synchronize across multiple hook instances on the page (e.g. NotificationBell and NotificationsPage)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleSync = (event: Event) => {
      const customEvent = event as CustomEvent;
      const detail = customEvent.detail;
      if (!detail) return;

      if (detail.type === "CLEAR_ALL") {
        setNotifications([]);
        setUnreadCount(0);
      } else if (detail.type === "MARK_ALL_READ") {
        setNotifications((prev) =>
          prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() }))
        );
        setUnreadCount(0);
      } else if (detail.type === "DELETE_ONE" && detail.id) {
        setNotifications((prev) => {
          const deleted = prev.find((n) => n.id === detail.id);
          if (deleted && !deleted.read_at) {
            setUnreadCount((c) => Math.max(0, c - 1));
          }
          return prev.filter((n) => n.id !== detail.id);
        });
      } else if (detail.type === "MARK_READ" && detail.id) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === detail.id ? { ...n, read_at: n.read_at || new Date().toISOString() } : n
          )
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } else if (detail.type === "INVITATION_HANDLED" && detail.matchId) {
        setPendingInvitationMatchIds((prev) => {
          const next = new Set(prev);
          next.delete(detail.matchId);
          return next;
        });
        if (detail.id) {
          setNotifications((prev) =>
            prev.map((n) => {
              if (n.id === detail.id && !n.read_at) {
                setUnreadCount((c) => Math.max(0, c - 1));
                return { ...n, read_at: new Date().toISOString() };
              }
              return n;
            })
          );
        }
      } else if (detail.type === "REFRESH" && user) {
        fetchNotifications(user.id);
      }
    };

    window.addEventListener("scoreboard:notifications-changed", handleSync);
    return () => {
      window.removeEventListener("scoreboard:notifications-changed", handleSync);
    };
  }, [user, fetchNotifications]);

  useEffect(() => {
    if (!user) return;

    // Use a unique channel name per hook instance to avoid conflicts
    const channelId = `user-notifications-${user.id}-${Math.random().toString(36).substring(2, 9)}`;
    let channel: any = null;

    try {
      channel = supabase
        .channel(channelId)
        .on('postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            if (payload.eventType === 'INSERT') {
              setNotifications(prev => [payload.new, ...prev.slice(0, 19)]);
              setUnreadCount(prev => prev + 1);
              const invMatchId = getInvitationMatchId(payload.new);
              if (invMatchId) {
                setPendingInvitationMatchIds((prev) => new Set(prev).add(invMatchId));
              }
              toast.info(`New Notification: ${payload.new.title}`);
            } else if (payload.eventType === 'UPDATE') {
              let shouldToast = false;
              setNotifications(prev => {
                const existing = prev.find(n => n.id === payload.new.id);
                shouldToast = Boolean(
                  payload.new.read_at == null &&
                    (!existing || existing.body !== payload.new.body || existing.title !== payload.new.title)
                );
                const next = existing
                  ? prev.map(n => n.id === payload.new.id ? payload.new : n)
                  : [payload.new, ...prev.slice(0, 19)];
                setUnreadCount(next.filter(n => !n.read_at).length);
                return next;
              });
              if (shouldToast && payload.new.title) {
                const topLine = typeof payload.new.body === 'string'
                  ? payload.new.body.split('\n')[0]
                  : '';
                toast.info(topLine ? `${payload.new.title}: ${topLine}` : payload.new.title);
              }
            } else if (payload.eventType === 'DELETE') {
              setNotifications(prev => {
                const next = prev.filter(n => n.id !== payload.old.id);
                setUnreadCount(next.filter(n => !n.read_at).length);
                return next;
              });
            }
          }
        );

      channel.subscribe((status: string, err?: Error) => {
        if (status === 'CHANNEL_ERROR' || err) {
          console.warn('[useNotifications] Realtime channel error (falling back to polling):', err || status);
        }
      });
    } catch (err) {
      console.warn('[useNotifications] Realtime subscription unavailable (insecure context or unsupported):', err);
    }

    return () => {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {
          // Swallow cleanup errors
        }
      }
    };
  }, [user, supabase]);

  const markAsRead = async (notificationId: string) => {
    if (!user) return;
    setNotifications(prev =>
      prev.map(n => (n.id === notificationId ? { ...n, read_at: new Date().toISOString() } : n))
    );
    setUnreadCount(c => Math.max(0, c - 1));
    notifySync({ type: "MARK_READ", id: notificationId });

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error marking notification as read:", error);
      toast.error("Failed to update notification");
      notifySync({ type: "REFRESH" });
    }
  };

  const markAllAsRead = async () => {
    if (!user) return;
    setNotifications(prev => prev.map(n => ({ ...n, read_at: new Date().toISOString() })));
    setUnreadCount(0);
    notifySync({ type: "MARK_ALL_READ" });

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);

    if (error) {
      console.error("Error marking all notifications as read:", error);
      toast.error("Failed to update notifications");
      notifySync({ type: "REFRESH" });
    }
  };

  const deleteNotification = async (id: string) => {
    if (!user) return;
    const prevNotifications = [...notifications];
    const deleted = prevNotifications.find(n => n.id === id);
    const prevUnread = unreadCount;

    setNotifications(prev => prev.filter(n => n.id !== id));
    if (deleted && !deleted.read_at) {
      setUnreadCount(c => Math.max(0, c - 1));
    }
    notifySync({ type: "DELETE_ONE", id });

    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error deleting notification:", error);
      toast.error("Failed to delete notification");
      setNotifications(prevNotifications);
      setUnreadCount(prevUnread);
      notifySync({ type: "REFRESH" });
    } else {
      toast.success("Notification removed");
    }
  };

  const deleteAllNotifications = async () => {
    if (!user || notifications.length === 0) return;
    const prevNotifications = [...notifications];
    const prevUnread = unreadCount;

    setNotifications([]);
    setUnreadCount(0);
    notifySync({ type: "CLEAR_ALL" });

    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("user_id", user.id);

    if (error) {
      console.error("Error clearing notifications:", error);
      toast.error("Failed to clear notifications");
      setNotifications(prevNotifications);
      setUnreadCount(prevUnread);
      notifySync({ type: "REFRESH" });
    } else {
      toast.success("All notifications cleared");
    }
  };

  const handleInvitation = async (notificationId: string, matchId: string, action: 'accept' | 'refuse') => {
    if (!user) return;
    
    const rpcName = action === 'accept' ? 'accept_umpire_invitation' : 'refuse_umpire_invitation';
    const { error } = await supabase.rpc(rpcName, {
      p_match_id: matchId,
      p_notification_id: notificationId
    });

    if (!error) {
      toast.success(action === 'accept' ? "Invitation accepted!" : "Invitation declined");
      setPendingInvitationMatchIds((prev) => {
        const next = new Set(prev);
        next.delete(matchId);
        return next;
      });
      setNotifications((prev) =>
        prev.map((n) => {
          if (n.id === notificationId && !n.read_at) {
            setUnreadCount((c) => Math.max(0, c - 1));
            return { ...n, read_at: new Date().toISOString() };
          }
          return n;
        })
      );
      notifySync({ type: "INVITATION_HANDLED", id: notificationId, matchId });
    } else {
      console.error(`Error ${action}ing invitation:`, error);
      toast.error(`Failed to ${action} invitation`);
    }
  };

  return {
    notifications,
    unreadCount,
    pendingInvitationMatchIds,
    loading,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteAllNotifications,
    handleInvitation,
    refreshNotifications: () => (user ? fetchNotifications(user.id) : Promise.resolve()),
  };
}
