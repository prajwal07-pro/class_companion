import { useState, useRef, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Camera, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { loadFaceApiModels, detectSingleFaceDescriptor } from '@/lib/faceApi';

export default function FaceRegistration() {
  const { state } = useLocation();
  const { createUserProfile, currentUser } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);

  const targetUserId = state?.userId || currentUser?.uid;
  const targetUserData = state?.userData || {
    name: currentUser?.displayName || 'Student',
    email: currentUser?.email || '',
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!currentUser || targetUserId !== currentUser.uid) {
      navigate('/auth', { replace: true });
      return;
    }
    if (!consentGiven) return;

    let cancelled = false;
    const init = async () => {
      try {
        await loadFaceApiModels();
        if (cancelled) return;
        setModelsLoaded(true);

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: 640, height: 480 },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err: any) {
        if (!cancelled) {
          setCameraError(err?.message || 'Camera permission denied or unavailable.');
        }
      }
    };

    init();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [consentGiven, currentUser, targetUserId, navigate, stopCamera]);

  const handleCapture = async () => {
    if (!videoRef.current || !targetUserId || !consentGiven) return;
    setScanning(true);
    try {
      const { descriptor } = await detectSingleFaceDescriptor(videoRef.current);
      const descriptorArray = Array.from(descriptor);
      await createUserProfile(targetUserId, targetUserData, descriptorArray);
      stopCamera();
      toast({ title: 'Registration Complete!', description: 'Your profile and Face ID are saved.' });
      navigate('/', { replace: true });
    } catch (err: any) {
      toast({
        title: 'Face Capture Issue',
        description: err?.message || 'Could not capture face. Try again or skip.',
        variant: 'destructive',
      });
    } finally {
      setScanning(false);
    }
  };

  const handleSkipBiometric = async () => {
    if (!targetUserId) return;
    setScanning(true);
    try {
      await createUserProfile(targetUserId, targetUserData);
      stopCamera();
      toast({ title: 'Profile Created', description: 'You can enroll Face ID later from your profile.' });
      navigate('/', { replace: true });
    } catch (err: any) {
      toast({
        title: 'Profile Error',
        description: err?.message || 'Failed to save profile',
        variant: 'destructive',
      });
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Optional Face ID Enrollment
          </CardTitle>
          <CardDescription>
            Enroll your face for quick second-factor verification, or continue with password-only sign-in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {cameraError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              {cameraError}
            </div>
          ) : (
            <div className="rounded-lg overflow-hidden border bg-black aspect-video relative">
              <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
              {consentGiven && !modelsLoaded && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white text-sm gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading face models...
                </div>
              )}
              {!consentGiven && <div className="absolute inset-0 flex items-center justify-center text-white text-sm bg-black/60">Give consent to start the camera, or continue without Face ID.</div>}
            </div>
          )}

          <div className="flex items-start space-x-2">
            <Checkbox
              id="biometric-consent"
              checked={consentGiven}
              onCheckedChange={(v) => setConsentGiven(Boolean(v))}
            />
            <Label htmlFor="biometric-consent" className="text-xs text-muted-foreground leading-snug">
              I consent to storing my 128-dimensional face descriptor privately in my account for identity verification.
            </Label>
          </div>

          <div className="space-y-2">
            <Button
              onClick={handleCapture}
              disabled={!modelsLoaded || scanning || !!cameraError || !consentGiven}
              className="w-full"
            >
              <Camera className="mr-2 h-4 w-4" />
              {scanning ? 'Processing...' : 'Capture Face & Finish'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleSkipBiometric}
              disabled={scanning}
              className="w-full"
            >
              Continue with Password Only
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
