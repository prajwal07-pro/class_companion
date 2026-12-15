import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { COLLECTIONS } from '@/schema/constants';
import { getDayName, getTimetableDocId, normalizeDepartment, normalizeSemester, toSafeDate } from '@/schema/normalize';

export interface ChatHistoryMessage { role: 'user' | 'assistant'; content: string }
export interface QuizQuestionItem { question: string; options: string[]; correctIndex: number; explanation?: string }

type Message = { role: 'system' | 'user' | 'assistant'; content: string };

async function complete(messages: Message[]): Promise<string> {
  if (!auth.currentUser) throw new Error('Sign in to use AI features.');
  const key = import.meta.env.VITE_GROQ_API_KEY;
  const model = import.meta.env.VITE_GROQ_MODEL;
  if (!key || !model) throw new Error('AI is unavailable. Set VITE_GROQ_API_KEY and VITE_GROQ_MODEL in this app.');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages, temperature: 0.3 }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => ({}));
    if (response.status === 429) throw new Error('AI free-tier rate limit reached. Please try again later.');
    if (response.status === 401 || response.status === 403) throw new Error('AI key is invalid or unauthorized. Check VITE_GROQ_API_KEY.');
    if (!response.ok) throw new Error(body.error?.message || `AI request failed (${response.status}).`);
    const reply = body.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) throw new Error('The AI returned an empty response.');
    return reply.trim();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw new Error('AI request timed out. Please retry.');
    throw error;
  } finally { window.clearTimeout(timer); }
}

async function campusContext(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to use the campus assistant.');
  const profile = await getDoc(doc(db, COLLECTIONS.USERS, user.uid));
  const data = profile.data();
  if (!data || data.role !== 'student' || data.accountStatus !== 'active') throw new Error('Student profile unavailable.');
  const department = normalizeDepartment(data.department);
  const semester = normalizeSemester(data.semester);
  const [assignments, announcements, events, attendance, timetable, buses] = await Promise.all([
    getDocs(query(collection(db, COLLECTIONS.ASSIGNMENTS), where('department', '==', department), where('semester', '==', semester), limit(15))),
    getDocs(query(collection(db, COLLECTIONS.ANNOUNCEMENTS), where('targetAudience', 'in', ['students', 'All Students', 'Students', 'All', department]), limit(10))),
    getDocs(query(collection(db, COLLECTIONS.CAREER_HUB), limit(10))),
    getDocs(query(collection(db, COLLECTIONS.ATTENDANCE), where('studentUid', '==', user.uid), limit(50))),
    getDoc(doc(db, COLLECTIONS.TIMETABLES, getTimetableDocId(department, semester, getDayName()))),
    getDocs(query(collection(db, COLLECTIONS.BUSES), limit(20))),
  ]);
  const attendanceRows = attendance.docs.map(d => d.data());
  const context = {
    scheduleToday: (Array.isArray(timetable.data()?.slots) ? timetable.data()!.slots : []).map((slot: Record<string, unknown>) => ({
      subject: slot.subject, teacher: slot.teacherName, room: slot.room, startTime: slot.startTime, endTime: slot.endTime,
    })),
    attendanceRecent50: {
      total: attendanceRows.length,
      present: attendanceRows.filter(row => row.status === 'present').length,
      bySubject: attendanceRows.reduce((acc: Record<string, { present: number; total: number }>, row) => {
        const subject = String(row.subjectName || 'Class');
        const current = acc[subject] || { present: 0, total: 0 };
        current.total += 1;
        if (row.status === 'present') current.present += 1;
        acc[subject] = current;
        return acc;
      }, {}),
    },
    assignments: assignments.docs.map(d => {
      const row = d.data();
      return { title: row.title, subject: row.subject, description: row.description, dueDate: toSafeDate(row.dueDate)?.toISOString() };
    }),
    announcements: announcements.docs.map(d => { const row = d.data(); return { title: row.title, content: row.content, priority: row.priority }; }),
    events: events.docs.map(d => { const row = d.data(); return { title: row.title, type: row.type, content: row.content, date: toSafeDate(row.date)?.toISOString(), venue: row.venue }; }),
    buses: buses.docs.map(d => { const row = d.data(); return { busNumber: row.busNumber, route: row.route, status: row.status, lastLocationUpdate: toSafeDate(row.lastLocationUpdate)?.toISOString() }; }),
  };
  return JSON.stringify(context);
}

export async function callAiChat(message: string, history: ChatHistoryMessage[] = []): Promise<string> {
  const context = await campusContext();
  return complete([
    { role: 'system', content: `You are a college student assistant. Answer from the authorized campus data below. Do not invent records. If missing, say so. Data: ${context}` },
    ...history.slice(-8).map(m => ({ role: m.role, content: m.content.slice(0, 2000) })),
    { role: 'user', content: message.slice(0, 2000) },
  ]);
}

export async function callAiQuiz(topic: string, count = 5, difficulty: 'easy' | 'medium' | 'hard' = 'medium'): Promise<QuizQuestionItem[]> {
  const raw = await complete([
    { role: 'system', content: `Generate ${Math.min(10, Math.max(1, count))} ${difficulty} multiple choice questions. Respond ONLY with a JSON array of objects: {"question":string,"options":[four strings],"correctIndex":0-3,"explanation":string}.` },
    { role: 'user', content: topic.slice(0, 2000) },
  ]);
  let parsed: unknown;
  try { parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')); }
  catch { throw new Error('AI returned invalid quiz data. Please retry.'); }
  if (!Array.isArray(parsed) || !parsed.every(q => typeof q.question === 'string' && Array.isArray(q.options) && q.options.length === 4 && q.options.every((option: unknown) => typeof option === 'string') && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4)) throw new Error('AI returned invalid quiz questions. Please retry.');
  return parsed as QuizQuestionItem[];
}

export async function callAiStudyAssistant(question: string, subject?: string): Promise<string> {
  return complete([
    { role: 'system', content: 'You are a concise study tutor. Explain clearly and acknowledge uncertainty.' },
    { role: 'user', content: `${subject ? `Subject: ${subject}. ` : ''}${question.slice(0, 2000)}` },
  ]);
}
