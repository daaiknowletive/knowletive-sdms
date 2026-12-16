"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { UserAvatar } from "@/components/common/UserAvatar";
import {
  loadValidatedProfileImageFile,
  ProfilePictureModal,
  type ImageMeta,
} from "@/components/student/ProfilePictureModal";
import { useStudentProfile } from "@/components/student/StudentProfileContext";

export function StudentProfileAvatarEditor({
  studentName,
  initialPhotoUrl,
  layout = "stacked",
}: {
  studentName: string;
  initialPhotoUrl: string | null;
  layout?: "stacked" | "inline";
}) {
  const router = useRouter();
  const profileCtx = useStudentProfile();
  const hydrateStudentProfile = profileCtx?.hydrateStudentProfile;
  const setContextPhotoUrl = profileCtx?.setProfilePhotoUrl;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pickedImage, setPickedImage] = useState<ImageMeta | null>(null);
  const [removing, setRemoving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [localPhotoUrl, setLocalPhotoUrl] = useState<string | null>(
    initialPhotoUrl
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    hydrateStudentProfile?.({
      profilePhotoUrl: initialPhotoUrl,
      fullName: studentName,
    });
  }, [hydrateStudentProfile, initialPhotoUrl, studentName]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const activePhotoUrl =
    profileCtx?.profilePhotoUrl !== undefined && profileCtx.fullName !== null
      ? profileCtx.profilePhotoUrl
      : localPhotoUrl;

  const handlePhotoUpdated = (nextUrl: string | null, message: string) => {
    setLocalPhotoUrl(nextUrl);
    setContextPhotoUrl?.(nextUrl);
    setErrorMessage(null);
    setToastMessage(message);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("knowletive:profile-photo-updated", {
          detail: { profilePhotoUrl: nextUrl },
        })
      );
    }
    router.refresh();
  };

  const openFilePicker = () => {
    if (removing || picking) return;
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleDirectFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;

    setPicking(true);
    setErrorMessage(null);
    try {
      const loaded = await loadValidatedProfileImageFile(file);
      setPickedImage(loaded);
      setModalOpen(true);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Please choose a valid JPG, JPEG, PNG, or WEBP image (max 2 MB)."
      );
    } finally {
      setPicking(false);
    }
  };

  const handleDirectRemove = async () => {
    if (!activePhotoUrl || removing || picking) return;
    setRemoving(true);
    setErrorMessage(null);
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
      handlePhotoUpdated(null, "Profile picture removed.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to remove profile picture."
      );
    } finally {
      setRemoving(false);
    }
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setPickedImage(null);
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={(e) => void handleDirectFileChange(e)}
        className="sr-only"
        aria-label="Choose profile photo"
      />

      <div
        className={
          layout === "inline"
            ? "flex flex-wrap items-center gap-5"
            : "flex flex-col items-start gap-3"
        }
      >
        <div
          className={
            layout === "stacked"
              ? "relative z-10 -mt-9 inline-block"
              : "relative z-10 inline-block"
          }
        >
          <button
            type="button"
            disabled={removing || picking}
            onClick={openFilePicker}
            aria-label={
              activePhotoUrl ? "Change profile photo" : "Upload profile photo"
            }
            title={
              activePhotoUrl
                ? "Click to change profile photo"
                : "Click to upload profile photo"
            }
            className="group relative rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-70"
          >
            <UserAvatar
              src={activePhotoUrl}
              name={studentName}
              sizeClass={
                layout === "inline"
                  ? "h-24 w-24 text-3xl"
                  : "h-[72px] w-[72px] text-2xl"
              }
              className="border-4 border-white shadow-md shadow-slate-900/15 transition duration-200 group-hover:brightness-95"
              badge={
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-blue-600 text-white shadow-md transition group-hover:scale-105 group-hover:bg-blue-700"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </span>
              }
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activePhotoUrl ? (
            <button
              type="button"
              disabled={removing || picking}
              onClick={openFilePicker}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span>{picking ? "Opening..." : "Upload Profile Photo"}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={removing || picking}
                onClick={openFilePicker}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>{picking ? "Opening..." : "Change Photo"}</span>
              </button>

              <button
                type="button"
                disabled={removing || picking}
                onClick={() => void handleDirectRemove()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {removing ? (
                  <>
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-red-600 border-t-transparent" />
                    <span>Removing...</span>
                  </>
                ) : (
                  <span>Remove Photo</span>
                )}
              </button>
            </>
          )}
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="w-full rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {errorMessage}
          </p>
        )}
      </div>

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-xl"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path
              d="m5 13 4 4L19 7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{toastMessage}</span>
        </div>
      )}

      <ProfilePictureModal
        open={modalOpen}
        onClose={handleModalClose}
        currentPhotoUrl={activePhotoUrl}
        studentName={studentName}
        initialImage={pickedImage}
        onPhotoUpdated={handlePhotoUpdated}
      />
    </>
  );
}

export default StudentProfileAvatarEditor;
