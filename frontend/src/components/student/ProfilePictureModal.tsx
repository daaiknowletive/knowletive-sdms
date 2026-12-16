"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent,
} from "react";
import { UserAvatar } from "@/components/common/UserAvatar";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const PREVIEW_SIZE = 240;
const EXPORT_SIZE = 400;

export interface ImageMeta {
  objectUrl: string;
  element: HTMLImageElement;
  naturalWidth: number;
  naturalHeight: number;
  filename: string;
}

export async function loadValidatedProfileImageFile(
  file: File
): Promise<ImageMeta> {
  const ext = getFileExtension(file.name);
  const mimeOk = !file.type || ALLOWED_MIME_TYPES.has(file.type.toLowerCase());
  if (!ALLOWED_EXTENSIONS.has(ext) || !mimeOk) {
    throw new Error(
      "Unsupported file format. Please choose a JPG, JPEG, PNG, or WEBP image."
    );
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new Error(
      "Image size exceeds 2 MB. Please select an image of 2 MB or less."
    );
  }

  if (file.size === 0) {
    throw new Error("Selected file is empty. Please choose a valid image.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => {
        if (!element.naturalWidth || !element.naturalHeight) {
          reject(
            new Error(
              "Could not read image dimensions. Please choose another file."
            )
          );
          return;
        }
        resolve(element);
      };
      element.onerror = () => {
        reject(
          new Error(
            "Unable to load the selected image file. Please try another JPG, PNG, or WEBP."
          )
        );
      };
      element.src = objectUrl;
    });

    return {
      objectUrl,
      element: img,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      filename: file.name,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

interface ProfilePictureModalProps {
  open: boolean;
  onClose: () => void;
  currentPhotoUrl: string | null;
  studentName: string;
  initialImage?: ImageMeta | null;
  onPhotoUpdated: (nextUrl: string | null, message: string) => void;
}

function getFileExtension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot).toLowerCase() : "";
}

function clampAxisOffset(
  value: number,
  axis: "x" | "y",
  imgW: number,
  imgH: number,
  rotationDeg: number,
  zoom: number,
  viewport: number
): number {
  const rotated = Math.abs(rotationDeg) % 180 !== 0;
  const effW = rotated ? imgH : imgW;
  const effH = rotated ? imgW : imgH;
  const scale = Math.max(viewport / effW, viewport / effH) * zoom;
  const renderedSize = (axis === "x" ? effW : effH) * scale;
  const maxOffset = Math.max(0, (renderedSize - viewport) / 2);
  return Math.max(-maxOffset, Math.min(maxOffset, value));
}

export function ProfilePictureModal(props: ProfilePictureModalProps) {
  if (!props.open) return null;
  return <ProfilePictureModalInner {...props} />;
}

function ProfilePictureModalInner({
  onClose,
  currentPhotoUrl,
  studentName,
  initialImage,
  onPhotoUpdated,
}: Omit<ProfilePictureModalProps, "open">) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
  } | null>(null);

  const [selectedImage, setSelectedImage] = useState<ImageMeta | null>(
    () => initialImage ?? null
  );
  const [zoom, setZoom] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [submitting, setSubmitting] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const revokeSelectedImage = useCallback((img: ImageMeta | null) => {
    if (img?.objectUrl) {
      URL.revokeObjectURL(img.objectUrl);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (selectedImage?.objectUrl) {
        URL.revokeObjectURL(selectedImage.objectUrl);
      }
    };
  }, [selectedImage]);

  const drawCanvas = useCallback(
    (canvas: HTMLCanvasElement, targetSize: number, imgMeta: ImageMeta) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      canvas.width = targetSize;
      canvas.height = targetSize;
      ctx.clearRect(0, 0, targetSize, targetSize);

      const rotated = Math.abs(rotationDeg) % 180 !== 0;
      const effW = rotated ? imgMeta.naturalHeight : imgMeta.naturalWidth;
      const effH = rotated ? imgMeta.naturalWidth : imgMeta.naturalHeight;
      const scale = Math.max(targetSize / effW, targetSize / effH) * zoom;
      const ratio = targetSize / PREVIEW_SIZE;

      ctx.save();
      ctx.translate(
        targetSize / 2 + panX * ratio,
        targetSize / 2 + panY * ratio
      );
      ctx.rotate((rotationDeg * Math.PI) / 180);
      ctx.scale(scale, scale);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        imgMeta.element,
        -imgMeta.naturalWidth / 2,
        -imgMeta.naturalHeight / 2
      );
      ctx.restore();
    },
    [panX, panY, rotationDeg, zoom]
  );

  useEffect(() => {
    if (!selectedImage || !previewCanvasRef.current) return;
    drawCanvas(previewCanvasRef.current, PREVIEW_SIZE, selectedImage);
  }, [selectedImage, drawCanvas]);

  const handleFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setError(null);
      try {
        const loaded = await loadValidatedProfileImageFile(file);
        setSelectedImage((prev) => {
          revokeSelectedImage(prev);
          return loaded;
        });
        setZoom(1);
        setRotationDeg(0);
        setPanX(0);
        setPanY(0);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load selected image file."
        );
      }
    },
    [revokeSelectedImage]
  );

  const onFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleFile(event.target.files?.[0] ?? null);
    event.target.value = "";
  };

  const onDropFile = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    if (submitting) return;
    void handleFile(event.dataTransfer.files?.[0] ?? null);
  };

  const updateZoom = (nextZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(3, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    if (selectedImage) {
      setPanX((px) =>
        clampAxisOffset(
          px,
          "x",
          selectedImage.naturalWidth,
          selectedImage.naturalHeight,
          rotationDeg,
          clampedZoom,
          PREVIEW_SIZE
        )
      );
      setPanY((py) =>
        clampAxisOffset(
          py,
          "y",
          selectedImage.naturalWidth,
          selectedImage.naturalHeight,
          rotationDeg,
          clampedZoom,
          PREVIEW_SIZE
        )
      );
    }
  };

  const rotateBy = (delta: number) => {
    const nextRot = (rotationDeg + delta + 360) % 360;
    setRotationDeg(nextRot);
    if (selectedImage) {
      setPanX(0);
      setPanY(0);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!selectedImage || submitting) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originPanX: panX,
      originPanY: panY,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!selectedImage || !dragStateRef.current) return;
    if (dragStateRef.current.pointerId !== event.pointerId) return;

    const dx = event.clientX - dragStateRef.current.startX;
    const dy = event.clientY - dragStateRef.current.startY;
    setPanX(
      clampAxisOffset(
        dragStateRef.current.originPanX + dx,
        "x",
        selectedImage.naturalWidth,
        selectedImage.naturalHeight,
        rotationDeg,
        zoom,
        PREVIEW_SIZE
      )
    );
    setPanY(
      clampAxisOffset(
        dragStateRef.current.originPanY + dy,
        "y",
        selectedImage.naturalWidth,
        selectedImage.naturalHeight,
        rotationDeg,
        zoom,
        PREVIEW_SIZE
      )
    );
  };

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current?.pointerId === event.pointerId) {
      dragStateRef.current = null;
    }
  };

  const exportCroppedBlob = async (imgMeta: ImageMeta): Promise<Blob> => {
    const offscreen = document.createElement("canvas");
    drawCanvas(offscreen, EXPORT_SIZE, imgMeta);

    const blob = await new Promise<Blob | null>((resolve) => {
      offscreen.toBlob(
        (b) => {
          if (b) {
            resolve(b);
            return;
          }
          offscreen.toBlob((png) => resolve(png), "image/png");
        },
        "image/webp",
        0.9
      );
    });

    if (!blob) {
      throw new Error("Failed to prepare cropped image.");
    }
    return blob;
  };

  const handleSave = async () => {
    if (!selectedImage || submitting) return;
    setSubmitting("save");
    setError(null);

    try {
      const blob = await exportCroppedBlob(selectedImage);
      const isWebp = blob.type === "image/webp";
      const file = new File(
        [blob],
        isWebp ? "profile.webp" : "profile.png",
        { type: isWebp ? "image/webp" : "image/png" }
      );

      if (file.size > MAX_FILE_BYTES) {
        throw new Error("Cropped image exceeds 2 MB limit. Try reducing zoom or using another photo.");
      }

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/student/profile-pic", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof result?.detail === "string"
            ? result.detail
            : "Unable to upload profile picture."
        );
      }

      const nextUrl =
        (result.profile_photo_url as string | null | undefined) ??
        (result.profile_pic_url as string | null | undefined) ??
        null;

      onPhotoUpdated(nextUrl, "Profile picture updated successfully!");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save profile picture."
      );
    } finally {
      setSubmitting(null);
    }
  };

  const handleRemove = async () => {
    if (submitting || !currentPhotoUrl) return;
    setSubmitting("remove");
    setError(null);

    try {
      const response = await fetch("/api/student/profile-pic", {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof result?.detail === "string"
            ? result.detail
            : "Unable to remove profile picture."
        );
      }
      onPhotoUpdated(null, "Profile picture removed.");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove profile picture."
      );
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-pic-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              id="profile-pic-modal-title"
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              {selectedImage ? "Preview & Crop Profile Photo" : "Upload Profile Photo"}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Upload JPG, JPEG, PNG, or WEBP (max 2 MB). Crop &amp; adjust in a 1:1 circle.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={onClose}
            aria-label="Close modal"
            className="grid h-8 w-8 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={onFileInputChange}
          className="hidden"
        />

        {!selectedImage ? (
          <div className="mt-5 space-y-5">
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-5">
              <UserAvatar
                src={currentPhotoUrl}
                name={studentName}
                sizeClass="h-24 w-24 text-3xl"
                className="ring-4 ring-white shadow-lg shadow-blue-600/20"
              />
              <span className="text-xs font-medium text-slate-500">
                {currentPhotoUrl ? "Current profile picture" : "Default initial avatar"}
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={onDropFile}
              onClick={() => !submitting && fileInputRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
                isDraggingFile
                  ? "border-blue-500 bg-blue-50/70"
                  : "border-slate-200 bg-slate-50/40 hover:border-blue-400 hover:bg-blue-50/30"
              }`}
            >
              <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8}>
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Click to select a photo or drag and drop
              </p>
              <p className="mt-1 text-xs text-slate-500">
                JPG, JPEG, PNG or WEBP · Up to 2 MB · Saved as 400×400 WebP
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex flex-col items-center">
              <div className="relative h-[240px] w-[240px] overflow-hidden rounded-full border-4 border-blue-500/80 bg-slate-900 shadow-xl ring-4 ring-blue-100">
                <canvas
                  ref={previewCanvasRef}
                  width={PREVIEW_SIZE}
                  height={PREVIEW_SIZE}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
                />
              </div>
              <p className="mt-2 text-[11px] font-medium text-slate-500">
                Drag image to adjust position · Output: 400×400 px
              </p>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="profile-zoom-slider"
                  className="text-xs font-semibold text-slate-700"
                >
                  Zoom ({zoom.toFixed(1)}×)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(submitting) || zoom <= 1}
                    onClick={() => updateZoom(zoom - 0.15)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(submitting) || zoom >= 3}
                    onClick={() => updateZoom(zoom + 0.15)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>
              <input
                id="profile-zoom-slider"
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={zoom}
                disabled={Boolean(submitting)}
                onChange={(e) => updateZoom(Number(e.target.value))}
                className="w-full accent-blue-600"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(submitting)}
                    onClick={() => rotateBy(-90)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    ↺ Rotate Left
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(submitting)}
                    onClick={() => rotateBy(90)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    ↻ Rotate Right
                  </button>
                </div>
                <button
                  type="button"
                  disabled={Boolean(submitting)}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-50"
                >
                  Choose another image
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            {currentPhotoUrl && (
              <button
                type="button"
                disabled={Boolean(submitting)}
                onClick={handleRemove}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
              >
                {submitting === "remove" ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-red-600 border-t-transparent" />
                    Removing...
                  </>
                ) : (
                  "Remove Photo"
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={Boolean(submitting)}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!selectedImage || Boolean(submitting)}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/25 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting === "save" ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Saving...
                </>
              ) : (
                "Save Photo"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProfilePictureModal;
