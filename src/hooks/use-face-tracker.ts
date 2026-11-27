import { useCallback, useEffect, useRef, useState } from "react";
import { distanceFromIrisMm, estimateFocalPx, pdFromIrisMm } from "@/lib/exam-logic";

// Video stays on the device: frames are analysed in the browser and only numbers leave this hook.
const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export interface FaceReading {
  faceFound: boolean;
  distanceMm: number;
  pdMm: number;
  brightness: number; // 0-255 average luminance
}

type Status = "idle" | "loading" | "running" | "denied" | "error";

export function useFaceTracker() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [reading, setReading] = useState<FaceReading>({ faceFound: false, distanceMm: 0, pdMm: 0, brightness: 0 });
  const stopRef = useRef<() => void>(() => {});

  const start = useCallback(async () => {
    if (status === "loading" || status === "running") return;
    setStatus("loading");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const video = videoRef.current;
      if (!video) throw new Error("no video element");
      video.srcObject = stream;
      await video.play();

      const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
      const landmarker = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
        runningMode: "VIDEO",
        numFaces: 1,
      });

      const canvas = document.createElement("canvas");
      canvas.width = 32;
      canvas.height = 18;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      let raf = 0;
      let last = 0;
      let stopped = false;

      const loop = () => {
        if (stopped) return;
        const now = performance.now();
        if (now - last > 100 && video.readyState >= 2) {
          last = now;
          const w = video.videoWidth;
          const h = video.videoHeight;
          const res = landmarker.detectForVideo(video, now);
          let brightness = 0;
          if (ctx) {
            ctx.drawImage(video, 0, 0, 32, 18);
            const px = ctx.getImageData(0, 0, 32, 18).data;
            let sum = 0;
            for (let i = 0; i < px.length; i += 4) sum += 0.2126 * (px[i] ?? 0) + 0.7152 * (px[i + 1] ?? 0) + 0.0722 * (px[i + 2] ?? 0);
            brightness = sum / (px.length / 4);
          }
          const lm = res.faceLandmarks[0];
          if (lm && lm.length >= 478) {
            const p = (i: number) => {
              const q = lm[i];
              return q ? { x: q.x * w, y: q.y * h } : { x: 0, y: 0 };
            };
            const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
            // Iris landmarks: 468 / 473 centres, 469-472 and 474-477 rings.
            const irisL = d(p(469), p(471));
            const irisR = d(p(474), p(476));
            const iris = (irisL + irisR) / 2;
            const gap = d(p(468), p(473));
            setReading({
              faceFound: true,
              distanceMm: distanceFromIrisMm(iris, estimateFocalPx(w)),
              pdMm: pdFromIrisMm(gap, iris),
              brightness,
            });
          } else {
            setReading((r) => ({ ...r, faceFound: false, brightness }));
          }
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      stopRef.current = () => {
        stopped = true;
        cancelAnimationFrame(raf);
        landmarker.close();
        stream.getTracks().forEach((t) => t.stop());
      };
      setStatus("running");
    } catch (e) {
      console.error(e);
      setStatus(e instanceof DOMException && e.name === "NotAllowedError" ? "denied" : "error");
    }
  }, [status]);

  useEffect(() => () => stopRef.current(), []);

  return { videoRef, status, reading, start, stop: () => stopRef.current() };
}
