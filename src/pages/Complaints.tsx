import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { COLLECTIONS } from '@/schema/constants';
import { normalizeDepartment, normalizeSemester } from '@/schema/normalize';

const schema = z.object({
  category: z.enum(['infrastructure', 'academic', 'ragging', 'other'], {
    required_error: 'Please select a category',
  }),
  description: z.string().min(20, 'Please provide at least 20 characters'),
  isAnonymous: z.boolean(),
});

type ComplaintFormValues = z.infer<typeof schema>;

export default function Complaints() {
  const { toast } = useToast();
  const { userData } = useAuth();
  const form = useForm<ComplaintFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { category: undefined, description: '', isAnonymous: false },
  });

  const onSubmit = async (values: ComplaintFormValues) => {
    try {
      await addDoc(collection(db, COLLECTIONS.COMPLAINTS), {
        studentUid: values.isAnonymous ? null : userData?.uid || null,
        studentName: values.isAnonymous ? null : userData?.name || null,
        department: values.isAnonymous ? null : normalizeDepartment(userData?.department),
        semester: values.isAnonymous ? null : normalizeSemester(userData?.semester),
        category: values.category,
        title: `${values.category.charAt(0).toUpperCase() + values.category.slice(1)} Complaint`,
        description: values.description.trim(),
        isAnonymous: values.isAnonymous,
        status: 'submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast({ title: 'Complaint submitted', description: 'We will review your complaint soon.' });
      form.reset({ category: undefined, description: '', isAnonymous: false });
    } catch (e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to submit complaint', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Complaint Box</h1>
      <Card>
        <CardHeader>
          <CardTitle>Submit a Complaint</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="infrastructure">Infrastructure</SelectItem>
                        <SelectItem value="academic">Academic</SelectItem>
                        <SelectItem value="ragging">Ragging / Harassment</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Describe the issue clearly..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="isAnonymous"
                render={({ field }) => (
                  <FormItem className="flex justify-between items-center border p-3 rounded-lg">
                    <div className="space-y-0.5">
                      <FormLabel>Submit Anonymously</FormLabel>
                      <p className="text-xs text-muted-foreground">
                        Your name and student ID will not be stored with this complaint.
                      </p>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                Submit
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
