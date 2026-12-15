import { useState } from 'react';
import { FaceLogin } from '@/components/auth/FaceLogin';
import { Mail, Hash, Building2, GraduationCap, LogOut } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { getDepartmentLabel, normalizeSemester } from '@/schema/normalize';

export default function Profile() {
  const { userData, logout } = useAuth();
  const [showFaceCheck, setShowFaceCheck] = useState(false);

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Profile</h1>
        <p className="text-muted-foreground">Your account information</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4 mb-6">
            <Avatar className="h-20 w-20">
              <AvatarImage src={userData?.profilePhoto} />
              <AvatarFallback className="text-2xl">{userData?.name?.charAt(0) || 'S'}</AvatarFallback>
            </Avatar>
            <div>
              <h2 className="text-xl font-bold text-foreground">{userData?.name || 'Student'}</h2>
              <p className="text-muted-foreground">{getDepartmentLabel(userData?.department)}</p>
            </div>
          </div>

          <div className="space-y-4">
            {[
              { icon: Mail, label: 'Email', value: userData?.email },
              { icon: Hash, label: 'Student ID', value: userData?.studentId },
              { icon: Building2, label: 'Department', value: getDepartmentLabel(userData?.department) },
              {
                icon: GraduationCap,
                label: 'Semester',
                value: userData?.semester ? `Semester ${normalizeSemester(userData.semester)}` : undefined,
              },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                <item.icon className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="font-medium">{item.value || '---'}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {userData?.hasBiometric && <div className="space-y-2"><Button variant="outline" onClick={() => setShowFaceCheck(!showFaceCheck)}>{showFaceCheck ? 'Close face check' : 'Verify enrolled face'}</Button><p className="text-xs text-muted-foreground">Optional client-side prototype check. Password sign-in remains required.</p>{showFaceCheck && <FaceLogin onBack={() => setShowFaceCheck(false)} />}</div>}

      <div className="flex gap-4">
        <Button variant="destructive" className="flex-1" onClick={logout}>
          <LogOut className="h-4 w-4 mr-2" />
          Sign Out
        </Button>
      </div>
    </div>
  );
}
