import * as faceapi from 'face-api.js';

const MODEL_URL = '/models';
let modelsLoaded = false;

export const loadFaceApiModels = async (): Promise<void> => {
  if (modelsLoaded) return;

  try {
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
    modelsLoaded = true;
  } catch (error) {
    console.error('Error loading face-api models:', error);
    throw new Error('Failed to load face recognition models from /models');
  }
};

export const detectSingleFaceDescriptor = async (
  videoElement: HTMLVideoElement
): Promise<{ descriptor: Float32Array; multipleFaces: boolean }> => {
  const detections = await faceapi
    .detectAllFaces(videoElement)
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length === 0) {
    throw new Error('No face detected. Please position your face clearly in the frame.');
  }
  if (detections.length > 1) {
    throw new Error('Multiple faces detected. Ensure only you are visible in the camera.');
  }
  return { descriptor: detections[0].descriptor, multipleFaces: false };
};

export const extractFaceDescriptor = async (
  videoElement: HTMLVideoElement
): Promise<Float32Array | null> => {
  const detections = await faceapi
    .detectAllFaces(videoElement)
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length !== 1) return null;
  return detections[0].descriptor;
};

export const compareFaceDescriptors = (
  descriptor1: Float32Array | number[],
  descriptor2: Float32Array | number[]
): number => {
  const arr1 = Array.from(descriptor1);
  const arr2 = Array.from(descriptor2);

  if (arr1.length !== arr2.length) {
    throw new Error('Face descriptors have incompatible dimensions');
  }

  let sum = 0;
  for (let i = 0; i < arr1.length; i++) {
    const diff = arr1[i] - arr2[i];
    sum += diff * diff;
  }

  return Math.sqrt(sum);
};

export const isFaceMatch = (
  descriptor1: Float32Array | number[],
  descriptor2: Float32Array | number[],
  threshold = 0.55
): boolean => {
  return compareFaceDescriptors(descriptor1, descriptor2) < threshold;
};

export { faceapi };
