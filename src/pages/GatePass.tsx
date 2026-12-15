import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, query, where, onSnapshot, Timestamp, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { COLLECTIONS, type GatePassStatus } from '@/schema/index';
import { normalizeDepartment, normalizeSemester, toSafeDate } from '@/schema/normalize';

interface GatePassRequest {
  id: string;
  reason: string;
  outTime: unknown;
  expectedReturn: unknown;
  status: GatePassStatus;
  createdAt: unknown;
}

const gatePassSchema = z
  .object({
    reason: z.string().min(10, 'Please provide a detailed reason (at least 10 characters)'),
    outDate: z.string().min(1, 'Exit date is required'),
    outTime: z.string().min(1, 'Exit time is required'),
    returnDate: z.string().min(1, 'Return date is required'),
    returnTime: z.string().min(1, 'Return time is required'),
  })
  .refine(
    (data) => {
      const out = new Date(`${data.outDate}T${data.outTime}`);
      const ret = new Date(`${data.returnDate}T${data.returnTime}`);
      return !Number.isNaN(out.getTime()) && !Number.isNaN(ret.getTime()) && ret.getTime() > out.getTime();
    },
    {
      message: 'Expected return time must be after exit time',
      path: ['returnTime'],
    }
  );

type GatePassFormValues = z.infer<typeof gatePassSchema>;

function GatePassCard({ request }: { request: GatePassRequest }) {
  const statusColors: Record<GatePassStatus, string> = {
    PENDING: 'bg-yellow-500/10 text-yellow-600',
    APPROVED: 'bg-primary/10 text-primary',
    REJECTED: 'bg-destructive/10 text-destructive',
    COMPLETED: 'bg-green-500/10 text-green-600',
  };
  const out = toSafeDate(request.outTime);
  const ret = toSafeDate(request.expectedReturn);

  return (
    <Card className="mb-4">
      <CardContent className="pt-4">
        <div className="flex justify-between items-start gap-2">
          <p className="font-medium">{request.reason}</p>
          <Badge className={statusColors[request.status] || statusColors.PENDING}>{request.status}</Badge>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Out: {out ? out.toLocaleString() : 'N/A'} {ret ? `• Return: ${ret.toLocaleString()}` : ''}
        </p>
      </CardContent>
    </Card>
  );
}

export default function GatePass() {
  const [requests, setRequests] = useState<GatePassRequest[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const { toast } = useToast();
  const { userData } = useAuth();
  const form = useForm<GatePassFormValues>({
    resolver: zodResolver(gatePassSchema),
    defaultValues: { reason: '', outDate: '', outTime: '', returnDate: '', returnTime: '' },
  });

  useEffect(() => {
    if (!userData?.uid) return;
    const q = query(collection(db, COLLECTIONS.GATE_PASSES), where('studentUid', '==', userData.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as GatePassRequest));
      list.sort((a, b) => (toSafeDate(b.createdAt)?.getTime() ?? 0) - (toSafeDate(a.createdAt)?.getTime() ?? 0));
      setRequests(list);
    });
    return () => unsubscribe();
  }, [userData?.uid]);

  const onSubmit = async (values: GatePassFormValues) => {
    if (!userData?.uid) return;
    try {
      const outDate = new Date(`${values.outDate}T${values.outTime}`);
      const returnDate = new Date(`${values.returnDate}T${values.returnTime}`);

      await addDoc(collection(db, COLLECTIONS.GATE_PASSES), {
        studentUid: userData.uid,
        studentName: userData.name || 'Student',
        studentId: userData.studentId || '',
        department: normalizeDepartment(userData.department),
        semester: normalizeSemester(userData.semester),
        reason: values.reason.trim(),
        outTime: Timestamp.fromDate(outDate),
        expectedReturn: Timestamp.fromDate(returnDate),
        status: 'PENDING',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setIsOpen(false);
      form.reset();
      toast({ title: 'Request submitted!' });
    } catch (e) {
      console.error(e);
      toast({ title: 'Error submitting request', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Gate Pass</h1>
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              New Request
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New Gate Pass Request</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="reason"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Reason</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Describe your reason for leaving campus..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="outDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Out Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="outTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Out Time</FormLabel>
                        <FormControl>
                          <Input type="time" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="returnDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Return Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="returnTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Return Time</FormLabel>
                        <FormControl>
                          <Input type="time" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                  Submit Request
                </Button>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="pending">
          {requests.filter((r) => r.status === 'PENDING').length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">No pending gate pass requests.</p>
          ) : (
            requests.filter((r) => r.status === 'PENDING').map((r) => <GatePassCard key={r.id} request={r} />)
          )}
        </TabsContent>
        <TabsContent value="history">
          {requests.filter((r) => r.status !== 'PENDING').length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">No past gate pass requests.</p>
          ) : (
            requests.filter((r) => r.status !== 'PENDING').map((r) => <GatePassCard key={r.id} request={r} />)
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
