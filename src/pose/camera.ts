import { CONFIG } from '../config';

export async function openCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Kein Kamerazugriff möglich. Die Seite muss über HTTPS geöffnet sein.');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: CONFIG.camera.width },
        height: { ideal: CONFIG.camera.height },
        frameRate: { ideal: CONFIG.camera.frameRate },
      },
    });
  } catch (error) {
    throw new Error(cameraErrorText(error));
  }
  video.srcObject = stream;
  await video.play();
  return stream;
}

function cameraErrorText(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
      return 'Kamera nicht erlaubt. Tippe in Chrome links neben der Adresse auf das Symbol und erlaube die Kamera.';
    case 'NotFoundError':
      return 'Keine Kamera gefunden.';
    case 'NotReadableError':
      return 'Die Kamera wird gerade von einer anderen App benutzt.';
    default:
      return `Kamera konnte nicht gestartet werden (${name || String(error)}).`;
  }
}
