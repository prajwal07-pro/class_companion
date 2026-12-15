import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Mail, Lock, KeyRound, ShieldAlert } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { SignupForm } from '@/components/auth/SignupForm';
import { firebaseConfigError } from '@/lib/firebase';
import { DEPARTMENTS, SEMESTERS } from '@/schema/constants';

export default function Auth() {
  const { currentUser, userData, isFullyAuthenticated, login, resetPassword, authError, logout, createUserProfile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [recovery, setRecovery] = useState({ name: '', studentId: '', department: '', semester: '' });
  const [recoveryError, setRecoveryError] = useState('');

  const completeProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!currentUser) return;
    setLoading(true);
    setRecoveryError('');
    try {
      await createUserProfile(currentUser.uid, { ...recovery, email: currentUser.email || '' });
      navigate('/', { replace: true });
    } catch (error) {
      setRecoveryError(error instanceof Error ? error.message : 'Could not create your profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isFullyAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isFullyAuthenticated, navigate]);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const result = await login(email, password);
    setLoading(false);

    if (result.success) {
      toast({ title: 'Welcome back!', description: 'Signed in successfully.' });
      navigate('/');
    } else {
      toast({
        title: 'Sign in failed',
        description: result.error || 'Invalid email or password',
        variant: 'destructive',
      });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast({ title: 'Enter email', description: 'Please enter your registered email address.', variant: 'destructive' });
      return;
    }
    setLoading(true);
    const res = await resetPassword(email);
    setLoading(false);
    if (res.success) {
      toast({ title: 'Reset email sent', description: 'Check your inbox for password reset instructions.' });
      setAuthMode('login');
    } else {
      toast({ title: 'Error', description: res.error || 'Could not send reset email', variant: 'destructive' });
    }
  };

  const handleSignupSuccess = (userId: string, data: Record<string, unknown>) => {
    navigate('/auth/register-face', { state: { userId, userData: data } });
  };

  // Incomplete registration recovery: signed into Firebase Auth, but missing Firestore profile
  if (currentUser && !userData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md border-primary/20 shadow-lg">
          <CardHeader className="text-center">
            <CardTitle>Complete Your Profile</CardTitle>
            <CardDescription>
              Your Firebase account ({currentUser.email}) is signed in, but your student profile is incomplete.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {authError && <p className="text-sm text-destructive">{authError}</p>}
            <form onSubmit={completeProfile} className="space-y-3">
              <Input aria-label="Full name" placeholder="Full name" required minLength={2} value={recovery.name} onChange={e => setRecovery({ ...recovery, name: e.target.value })} />
              <Input aria-label="Student ID" placeholder="Student ID" required value={recovery.studentId} onChange={e => setRecovery({ ...recovery, studentId: e.target.value })} />
              <select aria-label="Department" required className="w-full rounded-md border bg-background p-2" value={recovery.department} onChange={e => setRecovery({ ...recovery, department: e.target.value })}>
                <option value="">Select department</option>
                {DEPARTMENTS.map(dept => <option key={dept.code} value={dept.code}>{dept.label}</option>)}
              </select>
              <select aria-label="Semester" required className="w-full rounded-md border bg-background p-2" value={recovery.semester} onChange={e => setRecovery({ ...recovery, semester: e.target.value })}>
                <option value="">Select semester</option>
                {SEMESTERS.map(sem => <option key={sem} value={sem}>{sem}</option>)}
              </select>
              {recoveryError && <p className="text-sm text-destructive">{recoveryError}</p>}
              <Button type="submit" disabled={loading} className="w-full">Complete Profile Setup</Button>
            </form>
            <Button variant="outline" className="w-full" onClick={() => logout()}>
              Sign Out
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (authMode === 'register') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md border-primary/20 shadow-lg">
          <CardHeader className="text-center pb-2">
            <CardTitle className="text-2xl">Create Student Account</CardTitle>
            <CardDescription>Enter your academic details to register</CardDescription>
          </CardHeader>
          <CardContent>
            <SignupForm
              onSuccess={handleSignupSuccess}
              onSwitchToLogin={() => setAuthMode('login')}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (authMode === 'reset') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md border-primary/20 shadow-lg">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">Reset Password</CardTitle>
            <CardDescription>We will send a reset link to your college email</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="reset-email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="reset-email"
                    type="email"
                    placeholder="student@college.edu"
                    className="pl-9"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Send Reset Link
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => setAuthMode('login')}>
                Back to Sign In
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md border-primary/20 shadow-lg">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Student Portal</CardTitle>
          <CardDescription>Sign in with your college email and password</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {firebaseConfigError && (
            <Alert variant="destructive">
              <ShieldAlert className="h-4 w-4" />
              <AlertDescription>{firebaseConfigError}</AlertDescription>
            </Alert>
          )}
          {authError && (
            <Alert variant="destructive">
              <ShieldAlert className="h-4 w-4" />
              <AlertDescription>{authError}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="login-email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="login-email"
                  type="email"
                  placeholder="student@college.edu"
                  className="pl-9"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password">Password</Label>
                <button
                  type="button"
                  onClick={() => setAuthMode('reset')}
                  className="text-xs text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="login-password"
                  type="password"
                  placeholder="••••••••"
                  className="pl-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading || !!firebaseConfigError}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <KeyRound className="mr-2 h-4 w-4" />
                  Sign In
                </>
              )}
            </Button>
          </form>

          <div className="text-center text-sm text-muted-foreground pt-2">
            New student?{' '}
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className="text-primary font-medium hover:underline"
            >
              Create an account
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
