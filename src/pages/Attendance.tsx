import { useState, useEffect } from 'react';
import { 
  CalendarDays, CheckCircle2, XCircle, PieChart, Loader2, AlertTriangle, TrendingUp
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { COLLECTIONS } from '@/schema/constants';
import { toSafeDate } from '@/schema/normalize';

// Structure matches canonical Firestore 'attendance' document
interface AttendanceRecord {
  id: string;
  className?: string;
  subjectName?: string;
  date: string;
  department: string;
  semester: string;
  status: 'present' | 'absent';
  studentUid: string;
  studentName: string;
}

export default function Attendance() {
  const { userData } = useAuth();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Statistics State
  const [stats, setStats] = useState({
    total: 0,
    present: 0,
    absent: 0,
    percentage: 0
  });

  useEffect(() => {
    if (!userData?.uid) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, COLLECTIONS.ATTENDANCE),
      where('studentUid', '==', userData.uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rawRecords = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        } as AttendanceRecord));

        const unique = new Map<string, AttendanceRecord>();
        rawRecords.forEach(record => unique.set(`${record.studentUid}_${(record as any).sessionId || record.id}`, record));
        const fetchedRecords = [...unique.values()];
        fetchedRecords.sort(
          (a, b) => (toSafeDate(b.date)?.getTime() ?? 0) - (toSafeDate(a.date)?.getTime() ?? 0)
        );
        setRecords(fetchedRecords);

        const total = fetchedRecords.length;
        const present = fetchedRecords.filter((r) => r.status.toLowerCase() === 'present').length;
        const absent = total - present;
        const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

        setStats({ total, present, absent, percentage });
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching attendance:', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [userData?.uid]);

  // Determine Color for Progress Bar
  const getProgressColor = (pct: number) => {
    if (pct >= 75) return "bg-green-500";
    if (pct >= 60) return "bg-yellow-500";
    return "bg-red-500";
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6 container mx-auto max-w-5xl">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <PieChart className="h-8 w-8 text-primary" />
          Attendance Tracker
        </h1>
        <p className="text-muted-foreground text-lg">
          Track your daily attendance and maintain your eligibility.
        </p>
      </div>

      {/* --- 1. STATISTICS CARDS --- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Percentage Card */}
        <Card className="col-span-2 lg:col-span-1 border-primary/20 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Overall Attendance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold text-primary">{stats.percentage}%</div>
            <Progress 
              value={stats.percentage} 
              className="h-2 mt-3 bg-primary/20" 
              indicatorClassName={getProgressColor(stats.percentage)} 
            />
            <p className="text-xs text-muted-foreground mt-2">
              {stats.percentage < 75 ? (
                <span className="text-red-500 flex items-center gap-1 font-medium">
                  <AlertTriangle className="h-3 w-3" /> Low Attendance
                </span>
              ) : (
                <span className="text-green-600 flex items-center gap-1 font-medium">
                  <TrendingUp className="h-3 w-3" /> Good Standing
                </span>
              )}
            </p>
          </CardContent>
        </Card>

        {/* Present Card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Classes Present</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-500" />
              <div className="text-2xl font-bold">{stats.present}</div>
            </div>
          </CardContent>
        </Card>

        {/* Absent Card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Classes Absent</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-500" />
              <div className="text-2xl font-bold">{stats.absent}</div>
            </div>
          </CardContent>
        </Card>

        {/* Total Card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Classes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-xs text-muted-foreground mt-1">Recorded Sessions</p>
          </CardContent>
        </Card>
      </div>

      {/* --- 2. ATTENDANCE HISTORY LIST --- */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5" /> Recent History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {records.length > 0 ? (
            <div className="space-y-4">
              {records.map((record) => {
                const dateObj = new Date(record.date);
                const isPresent = record.status.toLowerCase() === 'present';

                return (
                  <div 
                    key={record.id} 
                    className="flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-accent/5 transition-colors"
                  >
                    <div className="flex items-start gap-4">
                      {/* Date Box */}
                      <div className="flex flex-col items-center justify-center w-14 h-14 bg-muted rounded-md border text-center">
                        <span className="text-xs font-semibold text-muted-foreground uppercase">
                          {dateObj.toLocaleDateString('en-US', { month: 'short' })}
                        </span>
                        <span className="text-xl font-bold text-foreground">
                          {dateObj.getDate()}
                        </span>
                      </div>
                      
                      {/* Details */}
                      <div>
                        <h4 className="font-semibold text-foreground">{record.className}</h4>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                          <span>{dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                          <span>•</span>
                          <span>{record.department}</span>
                        </div>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <Badge 
                      variant="outline" 
                      className={`px-3 py-1 flex items-center gap-1.5 ${
                        isPresent 
                          ? 'bg-green-500/10 text-green-600 border-green-200' 
                          : 'bg-red-500/10 text-red-600 border-red-200'
                      }`}
                    >
                      {isPresent ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {isPresent ? "Present" : "Absent"}
                    </Badge>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <p>No attendance records found yet.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}