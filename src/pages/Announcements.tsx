import { useState, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { collection, onSnapshot, limit, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { COLLECTIONS } from '@/schema/constants';
import { normalizeDepartment, toSafeDate } from '@/schema/normalize';

interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: string;
  targetAudience?: string;
  authorName?: string;
  createdAt: unknown;
}

export default function Announcements() {
  const { userData } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    const audience = ['students', 'All Students', 'Students', 'All', normalizeDepartment(userData?.department)];
    const q = query(collection(db, COLLECTIONS.ANNOUNCEMENTS), where('targetAudience', 'in', audience), limit(50));
    return onSnapshot(q, (snapshot) => {
      const studentDept = normalizeDepartment(userData?.department);
      const list = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() } as Announcement))
        .filter((a) => {
          const aud = (a.targetAudience || 'All').trim();
          if (['All', 'Students', 'All Students', 'students'].includes(aud)) return true;
          if (['Faculty Only', 'Faculty', 'faculty'].includes(aud)) return false;
          return normalizeDepartment(aud) === studentDept;
        }).sort((a, b) => (toSafeDate(b.createdAt)?.getTime() || 0) - (toSafeDate(a.createdAt)?.getTime() || 0));
      setAnnouncements(list);
    });
  }, [userData?.department]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Announcements</h1>
      {announcements.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-center text-muted-foreground">
            No announcements available right now.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {announcements.map((a) => {
            const isUrgent = String(a.priority || '').toLowerCase() === 'urgent';
            const created = toSafeDate(a.createdAt);
            return (
              <Card key={a.id} className={isUrgent ? 'border-destructive/50' : ''}>
                <CardContent className="pt-4">
                  <div className="flex justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {isUrgent && <AlertTriangle className="h-4 w-4 text-destructive" />}
                      <h3 className="font-semibold">{a.title}</h3>
                    </div>
                    {isUrgent && <Badge variant="destructive">Urgent</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground mb-2">{a.content}</p>
                  <p className="text-xs text-muted-foreground">
                    {created ? created.toLocaleString() : 'Just now'}
                    {a.authorName ? ` • ${a.authorName}` : ''}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
