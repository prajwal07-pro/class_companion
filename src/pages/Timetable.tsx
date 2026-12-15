import { useState, useEffect } from 'react';
import { Calendar, MapPin, Users, ChevronLeft, ChevronRight, Loader2, AlertCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { COLLECTIONS } from '@/schema/constants';
import { getDayName, getDepartmentLabel, getTimetableDocId, normalizeDepartment, normalizeSemester } from '@/schema/normalize';

interface TimetableSlot {
  id: string;
  subject: string;
  teacher: string;
  room: string;
  startTime: string; 
  endTime: string;   
  type: 'lecture' | 'lab' | 'tutorial';
}

// Matches canonical Firestore 'slots' array structure (with legacy fallback)
interface FirestoreSlot {
  slotId?: string;
  subject: string;
  teacherName: string;
  room?: string;
  startTime?: string;
  endTime?: string;
  time?: string; // legacy fallback
}

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const today = new Date();
const currentDayIndex = days.indexOf(getDayName(today)); 
const currentDay = currentDayIndex >= 0 && currentDayIndex < 5 ? days[currentDayIndex] : 'Monday';

const typeConfig = {
  lecture: { label: 'Lecture', color: 'bg-primary/10 text-primary border-primary/20' },
  lab: { label: 'Lab', color: 'bg-purple-500/10 text-purple-600 border-purple-500/20' },
  tutorial: { label: 'Tutorial', color: 'bg-muted text-muted-foreground border-muted' },
};

export default function Timetable() {
  const { userData } = useAuth();
  const [selectedDayIndex, setSelectedDayIndex] = useState(days.indexOf(currentDay));
  const selectedDay = days[selectedDayIndex];
  
  const [schedule, setSchedule] = useState<TimetableSlot[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userData?.department || !userData?.semester) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const dept = normalizeDepartment(userData.department);
    const sem = normalizeSemester(userData.semester);
    const docId = getTimetableDocId(dept, sem, selectedDay);

    const unsubscribe = onSnapshot(
      doc(db, COLLECTIONS.TIMETABLES, docId),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const rawSlots = (data.slots || []) as FirestoreSlot[];

          const formattedSlots: TimetableSlot[] = rawSlots.map((slot, index) => {
            const start = slot.startTime || slot.time || '09:00';
            let end = slot.endTime;
            if (!end) {
              const [h, m] = start.split(':').map(Number);
              const endH = ((h || 9) + 1).toString().padStart(2, '0');
              end = `${endH}:${(m ?? 0).toString().padStart(2, '0')}`;
            }

            return {
              id: slot.slotId || `${docId}_${index}`,
              subject: slot.subject || 'Unknown Subject',
              teacher: slot.teacherName || 'Unknown Teacher',
              room: slot.room || 'Classroom',
              startTime: start,
              endTime: end,
              type: 'lecture',
            };
          });

          formattedSlots.sort((a, b) => a.startTime.localeCompare(b.startTime));
          setSchedule(formattedSlots);
        } else {
          setSchedule([]);
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching timetable:', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [selectedDay, userData?.department, userData?.semester]);

  const goToPrevDay = () => setSelectedDayIndex((prev) => (prev > 0 ? prev - 1 : 4));
  const goToNextDay = () => setSelectedDayIndex((prev) => (prev < 4 ? prev + 1 : 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-foreground">Timetable</h1>
        <p className="text-muted-foreground">
          {userData?.department
            ? `${getDepartmentLabel(userData.department)} (Semester ${normalizeSemester(userData.semester)})`
            : 'Weekly Schedule'}
        </p>
      </div>

      {/* Day Selector */}
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <Button variant="ghost" size="icon" onClick={goToPrevDay}>
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="flex gap-2 overflow-x-auto no-scrollbar px-2">
              {days.map((day, index) => (
                <Button 
                  key={day} 
                  variant={selectedDayIndex === index ? 'default' : 'ghost'} 
                  size="sm" 
                  onClick={() => setSelectedDayIndex(index)} 
                  className="min-w-[80px]"
                >
                  {day.slice(0, 3)}
                  {day === currentDay && <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
                </Button>
              ))}
            </div>
            <Button variant="ghost" size="icon" onClick={goToNextDay}>
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Schedule List */}
      <div className="space-y-3">
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : schedule.length > 0 ? (
          schedule.map((slot) => {
            const config = typeConfig[slot.type] || typeConfig.lecture;
            
            // Highlight Current Class Logic
            const now = new Date();
            const [startH, startM] = slot.startTime.split(':').map(Number);
            const [endH, endM] = slot.endTime.split(':').map(Number);
            const currentMins = now.getHours() * 60 + now.getMinutes();
            const startMins = startH * 60 + startM;
            const endMins = endH * 60 + endM;
            
            const isLive = (days[days.indexOf(currentDay)] === selectedDay) && 
                           (currentMins >= startMins && currentMins < endMins);

            return (
              <Card key={slot.id} className={`transition-all ${isLive ? 'border-primary shadow-md bg-primary/5' : ''}`}>
                <CardContent className="py-4">
                  <div className="flex items-start gap-4">
                    <div className="text-center min-w-[60px]">
                      <p className={`font-semibold ${isLive ? 'text-primary' : 'text-foreground'}`}>{slot.startTime}</p>
                      <p className="text-xs text-muted-foreground">{slot.endTime}</p>
                    </div>
                    
                    <div className="relative flex flex-col items-center self-stretch">
                       <div className={`w-1 flex-1 rounded-full ${isLive ? 'bg-primary' : 'bg-border'}`} />
                    </div>

                    <div className="flex-1">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className="font-semibold text-foreground">{slot.subject}</h3>
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Users className="h-3 w-3" />
                            <span>{slot.teacher}</span>
                          </div>
                        </div>
                        <Badge variant="outline" className={config.color}>
                          {isLive && <span className="mr-1 animate-pulse">●</span>}
                          {config.label}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1 text-sm text-muted-foreground">
                        <MapPin className="h-3 w-3" />
                        <span>{slot.room}</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground flex flex-col items-center">
              <Calendar className="h-12 w-12 mb-3 opacity-20" />
              <p>No classes scheduled for {selectedDay}</p>
              
              {(!userData?.department || !userData?.semester) && (
                <div className="mt-4 flex items-center gap-2 text-xs text-yellow-600 bg-yellow-50 px-3 py-2 rounded-md">
                  <AlertCircle className="h-4 w-4" />
                  <span>Please update your profile with Department & Semester.</span>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}