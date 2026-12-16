"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

interface StudentProfileContextValue {
  profilePhotoUrl: string | null;
  fullName: string | null;
  hydrateStudentProfile: (data: {
    profilePhotoUrl?: string | null;
    fullName?: string | null;
  }) => void;
  setProfilePhotoUrl: (url: string | null) => void;
  refreshStudentProfile: () => Promise<void>;
}

const StudentProfileContext = createContext<StudentProfileContextValue | null>(
  null
);

export function StudentProfileProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [profilePhotoUrl, setProfilePhotoUrlState] = useState<string | null>(
    null
  );
  const [fullName, setFullName] = useState<string | null>(null);
  const hasExplicitMutationRef = useRef(false);

  const hydrateStudentProfile = useCallback(
    ({
      profilePhotoUrl: nextUrl,
      fullName: nextName,
    }: {
      profilePhotoUrl?: string | null;
      fullName?: string | null;
    }) => {
      if (nextUrl !== undefined && !hasExplicitMutationRef.current) {
        setProfilePhotoUrlState(nextUrl ?? null);
      }
      if (nextName !== undefined && nextName !== null) {
        setFullName(nextName);
      }
    },
    []
  );

  const setProfilePhotoUrl = useCallback((url: string | null) => {
    hasExplicitMutationRef.current = true;
    setProfilePhotoUrlState(url);
  }, []);

  const refreshStudentProfile = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) return;
      const data = await response.json();
      if (data && typeof data === "object") {
        const photo =
          (data.profile_photo_url as string | null | undefined) ??
          (data.profile_pic_url as string | null | undefined) ??
          null;
        setProfilePhotoUrlState(photo);
        if (typeof data.full_name === "string" && data.full_name.trim()) {
          setFullName(data.full_name);
        }
      }
    } catch {
      // Keep current context values when offline or transient failure occurs.
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok || !active) return;
        const data = await response.json();
        if (!active || !data || typeof data !== "object") return;
        if (!hasExplicitMutationRef.current) {
          const photo =
            (data.profile_photo_url as string | null | undefined) ??
            (data.profile_pic_url as string | null | undefined) ??
            null;
          setProfilePhotoUrlState(photo);
        }
        if (typeof data.full_name === "string" && data.full_name.trim()) {
          setFullName(data.full_name);
        }
      } catch {
        // Ignore silent background sync errors.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <StudentProfileContext.Provider
      value={{
        profilePhotoUrl,
        fullName,
        hydrateStudentProfile,
        setProfilePhotoUrl,
        refreshStudentProfile,
      }}
    >
      {children}
    </StudentProfileContext.Provider>
  );
}

export function useStudentProfile() {
  return useContext(StudentProfileContext);
}
