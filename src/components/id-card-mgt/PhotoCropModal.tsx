"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CustomModal from "@/src/components/ui/CustomModal";
import { Button } from "@/components/ui/button";

/**
 * Crop a photo to the ID card's photo frame.
 *
 * The frame on the card is 56.693 x 72.284 pt with rounded corners
 * (api-v1 services/credentials/card/template_v1.html). The crop box here has
 * the same shape and corner radius, the image always covers it (it can be
 * zoomed and dragged, never shrunk past the frame), and the result is a JPEG at
 * the size the server stores, so what the agent frames is what prints.
 */
const FRAME_ASPECT = 56.693 / 72.284;
const OUT_W = 944;
const OUT_H = Math.round(OUT_W / FRAME_ASPECT);
const VIEW_W = 300;                       // on-screen crop box
const VIEW_H = Math.round(VIEW_W / FRAME_ASPECT);
const RADIUS = Math.round(VIEW_W * (4.535 / 56.693));
const MAX_ZOOM = 4;

type Pan = { x: number; y: number };

export default function PhotoCropModal({
  file,
  isOpen,
  onClose,
  onConfirm,
  busy = false,
}: {
  file: File | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (cropped: File) => void;
  busy?: boolean;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pan>({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);
  const drag = useRef<{ start: Pan; pan: Pan } | null>(null);

  useEffect(() => {
    if (!file) return;
    setError(null);
    setImg(null);
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      setImg(image);
      setZoom(1);
      setPan({ x: 0, y: 0 });
    };
    image.onerror = () => setError("That file couldn't be opened as an image. Please choose a JPG, PNG or WEBP.");
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Scale at zoom 1 = the smallest that still covers the frame.
  const coverScale = img ? Math.max(VIEW_W / img.naturalWidth, VIEW_H / img.naturalHeight) : 1;
  const scale = coverScale * zoom;
  const drawnW = img ? img.naturalWidth * scale : 0;
  const drawnH = img ? img.naturalHeight * scale : 0;

  // Keep the image covering the frame: pan is the image's offset from centred.
  const clamp = useCallback(
    (p: Pan): Pan => {
      const maxX = Math.max(0, (drawnW - VIEW_W) / 2);
      const maxY = Math.max(0, (drawnH - VIEW_H) / 2);
      return { x: Math.min(maxX, Math.max(-maxX, p.x)), y: Math.min(maxY, Math.max(-maxY, p.y)) };
    },
    [drawnW, drawnH],
  );

  useEffect(() => setPan((p) => clamp(p)), [clamp]);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { start: { x: e.clientX, y: e.clientY }, pan };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    setPan(clamp({
      x: drag.current.pan.x + (e.clientX - drag.current.start.x),
      y: drag.current.pan.y + (e.clientY - drag.current.start.y),
    }));
  };
  const onPointerUp = () => { drag.current = null; };

  const confirm = () => {
    if (!img) return;
    // The frame's top-left, in the image's own pixels.
    const left = (drawnW - VIEW_W) / 2 - pan.x;
    const top = (drawnH - VIEW_H) / 2 - pan.y;
    const sx = left / scale;
    const sy = top / scale;
    const sw = VIEW_W / scale;
    const sh = VIEW_H / scale;

    const canvas = document.createElement("canvas");
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Your browser couldn't crop the photo. Please try another browser.");
      return;
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, OUT_W, OUT_H);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Your browser couldn't crop the photo. Please try another browser.");
          return;
        }
        onConfirm(new File([blob], "id-card-photo.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.92,
    );
  };

  const tooSmall = img && Math.min(img.naturalWidth, img.naturalHeight) < 300;

  return (
    <CustomModal isOpen={isOpen} onClose={busy ? () => {} : onClose} title="Crop your photo">
      <div className="flex flex-col items-center gap-4">
        <p className="text-sm text-gray-500 text-center">
          Drag to position your face in the frame and use the slider to zoom. Use a clear,
          front-facing photo with your face and shoulders visible.
        </p>

        <div
          className="relative overflow-hidden bg-[#131b21] touch-none cursor-grab active:cursor-grabbing"
          style={{ width: VIEW_W, height: VIEW_H, borderRadius: RADIUS, outline: "2px solid #028090" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={img.src}
              alt=""
              draggable={false}
              className="absolute max-w-none select-none"
              style={{
                width: drawnW,
                height: drawnH,
                left: (VIEW_W - drawnW) / 2 + pan.x,
                top: (VIEW_H - drawnH) / 2 + pan.y,
              }}
            />
          )}
          {!img && !error && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">
              Loading…
            </div>
          )}
        </div>

        <label className="w-full max-w-[300px] flex items-center gap-3 text-sm text-gray-600">
          <span>Zoom</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={!img}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-[#028090]"
          />
        </label>

        {tooSmall && (
          <p className="text-sm text-amber-700 text-center">
            This photo is quite small and may print blurry. A photo at least 600 pixels wide works best.
          </p>
        )}
        {error && <p className="text-sm text-red-600 text-center">{error}</p>}

        <div className="flex w-full justify-end gap-2 pt-2 border-t">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={confirm} disabled={!img || busy} className="bg-[#028090] hover:bg-[#016171]">
            {busy ? "Saving…" : "Use this photo"}
          </Button>
        </div>
      </div>
    </CustomModal>
  );
}
