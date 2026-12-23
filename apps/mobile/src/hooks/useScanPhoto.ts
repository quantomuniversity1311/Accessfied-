import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { qa } from '@/api/client';

function toDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Photo could not be read'));
    reader.readAsDataURL(blob);
  });
}

/**
 * The student's photo for one scan, so staff can compare faces. The server sends it only to the
 * staff member who made the scan, shortly after it, and only when the decision reveals identity.
 * It is held in memory for as long as the result is on screen.
 */
export function useScanPhoto(scanId: string | undefined, hasPhoto: boolean): string | undefined {
  // Tagged with its scan, so a photo can never show on another student's result.
  const [photo, setPhoto] = useState<{ scanId: string; uri: string }>();
  useEffect(() => {
    if (!scanId || !hasPhoto) return;
    let cancelled = false;
    let objectUrl: string | undefined;
    void (async () => {
      try {
        const response = await qa.fetch(`/api/v1/scans/${encodeURIComponent(scanId)}/student-photo`);
        if (!response.ok || cancelled) return;
        const blob = await response.blob();
        if (cancelled) return;
        if (Platform.OS === 'web') {
          objectUrl = URL.createObjectURL(blob);
          setPhoto({ scanId, uri: objectUrl });
        } else {
          const uri = await toDataUri(blob);
          if (!cancelled) setPhoto({ scanId, uri });
        }
      } catch {
        // The verdict stands without a photo; initials are shown instead.
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [scanId, hasPhoto]);
  return photo && photo.scanId === scanId && hasPhoto ? photo.uri : undefined;
}
